import { describe, expect, it } from 'vitest';
import { adaptiveSettingsPatch, adaptiveTargets, estimateExpenditure, linearTrend, shouldSuggestAdjust } from '../../lib/adaptive.js';
import { addDays } from '../../lib/dates.js';
import { generateDemoState } from '../../lib/demo.js';
import { FOODS } from '../../lib/foods-db.js';
import { initialState, setProfile, targetsOn, updateSettings } from '../../lib/state.js';
import { portionLabel, suggestFoods } from '../../lib/suggest.js';

const TODAY = '2026-12-08';
const PROFILE = { name: '', sex: 'male', birthDate: '1990-05-01', heightCm: 178, activity: 'moderate', goal: 'lose', rateKgPerWeek: 0.5 };

/** Estado sintético: come `intake` kcal/día y su peso cambia `kgPerDay` al día. */
function synthetic({ intake, kgPerDay, days = 28, startKg = 85, noise = 0, logEvery = 1, weighEvery = 2, extraLowDays = 0 }) {
    let s = setProfile(initialState(), PROFILE, startKg);
    s = { ...s, weights: [], meals: [] };
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
    for (let i = days; i >= 0; i--) {
        const date = addDays(TODAY, -i);
        const dayIndex = days - i;
        if (i > 0 && dayIndex % logEvery === 0) {
            const kcal = dayIndex < extraLowDays ? 400 : intake;
            s.meals.push({ id: `m${i}`, date, mealType: 'lunch', name: 'Comida', grams: kcal, per100: { kcal: 100, protein: 5, carbs: 12, fat: 3, fiber: 1 }, createdAt: `${date}T12:00:00Z` });
        }
        if (dayIndex % weighEvery === 0) s.weights.push({ date, kg: Math.round((startKg + kgPerDay * dayIndex + noise * rand()) * 10) / 10 });
    }
    return s;
}

describe('regresión lineal', () => {
    it('recupera pendiente exacta y error nulo con datos perfectos', () => {
        const t = linearTrend([0, 1, 2, 3].map((x) => ({ x, y: 80 - 0.1 * x })));
        expect(t.slope).toBeCloseTo(-0.1, 10);
        expect(t.se).toBeCloseTo(0, 10);
        expect(t.r2).toBeCloseTo(1, 10);
    });
});

describe('gasto energético real', () => {
    it('calcula el gasto a partir de ingesta y tendencia de peso', () => {
        // Come 2200 y pierde 0,5 kg/semana → gasto ≈ 2200 + 0,5 × 7700 / 7 = 2750
        const e = estimateExpenditure(synthetic({ intake: 2200, kgPerDay: -0.5 / 7 }), TODAY);
        expect(e.status).toBe('ok');
        expect(e.observed).toBeGreaterThanOrEqual(2730);
        expect(e.observed).toBeLessThanOrEqual(2770);
        expect(e.trendKgPerWeek).toBeCloseTo(-0.5, 1);
        expect(e.confidence).toBe('alta');
        expect(e.margin).toBe(100); // margen mínimo honesto
    });

    it('con peso estable el gasto es la ingesta media', () => {
        const e = estimateExpenditure(synthetic({ intake: 2500, kgPerDay: 0 }), TODAY);
        expect(e.observed).toBe(2500);
    });

    it('el ruido de la báscula amplía el margen y baja la confianza', () => {
        const clean = estimateExpenditure(synthetic({ intake: 2200, kgPerDay: -0.07 }), TODAY);
        const noisy = estimateExpenditure(synthetic({ intake: 2200, kgPerDay: -0.07, noise: 1.5, weighEvery: 4 }), TODAY);
        expect(noisy.margin).toBeGreaterThan(clean.margin);
        expect(['media', 'baja']).toContain(noisy.confidence);
    });

    it('excluye días con muy pocas calorías registradas (incompletos)', () => {
        const e = estimateExpenditure(synthetic({ intake: 2200, kgPerDay: 0, extraLowDays: 5 }), TODAY);
        expect(e.excludedDays).toBe(5);
        expect(e.observed).toBe(2200);
    });

    it('pide más datos si no hay suficientes días o pesadas', () => {
        const fewDays = estimateExpenditure(synthetic({ intake: 2200, kgPerDay: 0, logEvery: 4 }), TODAY);
        expect(fewDays.status).toBe('insufficient');
        expect(fewDays.loggedDays).toBeLessThan(10);
        const fewWeights = estimateExpenditure(synthetic({ intake: 2200, kgPerDay: 0, weighEvery: 14 }), TODAY);
        expect(fewWeights.status).toBe('insufficient');
        expect(estimateExpenditure(initialState(), TODAY).status).toBe('no-profile');
    });

    it('marca como incoherentes resultados imposibles', () => {
        // Registra 1400 kcal y aun así engorda 1 kg/semana: saldría un gasto de ~300 kcal.
        const e = estimateExpenditure(synthetic({ intake: 1400, kgPerDay: 1 / 7 }), TODAY);
        expect(e.status).toBe('incoherent');
        // Con 1000 kcal todos los días parecen incompletos y no se estima nada.
        expect(estimateExpenditure(synthetic({ intake: 1000, kgPerDay: 0 }), TODAY).status).toBe('insufficient');
    });

    it('recalcula objetivos manteniendo objetivo y ritmo, y decide si proponer el ajuste', () => {
        const s = synthetic({ intake: 2200, kgPerDay: -0.5 / 7 });
        const e = estimateExpenditure(s, TODAY);
        const t = adaptiveTargets(s, TODAY, e);
        expect(t.tdee).toBe(e.observed);
        expect(t.calories).toBe(Math.round((e.observed - 550) / 10) * 10);
        // Diferencia con la fórmula: se propone solo si es de 100 kcal o más
        expect(shouldSuggestAdjust(s, e)).toBe(Math.abs(e.observed - e.formula) >= 100);
        const applied = updateSettings(s, adaptiveSettingsPatch(t, e, TODAY));
        expect(targetsOn(applied, TODAY).calories).toBe(t.calories);
        expect(shouldSuggestAdjust(applied, e)).toBe(false);
    });

    it('funciona con los datos de ejemplo', () => {
        const e = estimateExpenditure(generateDemoState(TODAY), TODAY);
        expect(e.status).toBe('ok');
        expect(e.observed).toBeGreaterThan(2200);
        expect(e.observed).toBeLessThan(3000);
    });
});

describe('Cierra tu día', () => {
    it('no sugiere nada si quedan menos de 150 kcal', () => {
        expect(suggestFoods({ kcal: 100, protein: 30, carbs: 10, fat: 2 }, FOODS)).toEqual([]);
    });

    it('prioriza proteína cuando falta, sin pasarse de calorías y con variedad', () => {
        const r = { kcal: 400, protein: 35, carbs: 20, fat: 5 };
        const s = suggestFoods(r, FOODS);
        expect(s).toHaveLength(3);
        for (const x of s) {
            expect(x.nutrients.kcal).toBeLessThanOrEqual(r.kcal + 40);
            expect(x.nutrients.protein).toBeGreaterThanOrEqual(20);
        }
        expect(new Set(s.map((x) => x.food.category)).size).toBe(3);
    });

    it('con la proteína cubierta sugiere carbohidratos y nunca grasas, salsas, bebidas o dulces', () => {
        const s = suggestFoods({ kcal: 300, protein: -10, carbs: 60, fat: 8 }, FOODS);
        expect(s[0].nutrients.carbs).toBeGreaterThan(30);
        for (const x of suggestFoods({ kcal: 900, protein: 20, carbs: 100, fat: 40 }, FOODS, { limit: 10 })) {
            expect(['Grasas', 'Salsas', 'Bebidas', 'Dulces y snacks']).not.toContain(x.food.category);
        }
    });

    it('prefiere ligeramente los alimentos que sueles comer y describe la ración', () => {
        const r = { kcal: 400, protein: 35, carbs: 20, fat: 5 };
        const base = { category: 'Pescados', serving: { name: 'filete', grams: 150 } };
        const a = { ...base, id: 'a', name: 'A', per100: { kcal: 110, protein: 24, carbs: 0, fat: 1.2, fiber: 0 } };
        const b = { ...base, id: 'b', name: 'B', per100: { kcal: 112, protein: 23, carbs: 0, fat: 1.5, fiber: 0 } };
        // Dos pescados casi iguales: sin preferencias gana uno; marcando el otro como habitual, gana el otro.
        const winner = suggestFoods(r, [a, b])[0].food.id;
        const other = winner === 'a' ? 'b' : 'a';
        expect(suggestFoods(r, [a, b], { favoriteIds: new Set([other]) })[0].food.id).toBe(other);
        expect(portionLabel({ food: { serving: { name: 'filete', grams: 150 } }, grams: 150, portions: 1 })).toBe('1 filete (150 g)');
        expect(portionLabel({ food: { serving: { name: 'filete', grams: 150 } }, grams: 225, portions: 1.5 })).toBe('225 g (1½ × filete)');
    });
});
