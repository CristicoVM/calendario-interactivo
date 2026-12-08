import { describe, expect, it } from 'vitest';
import {
    calcBMR,
    calcTDEE,
    calcTargets,
    calcBMI,
    checkEnergyConsistency,
    nutrientsFor,
    sumEntries,
    calorieStatus,
    macroEnergySplit,
    mergeTargets,
    validatePer100,
    movingAverage,
    weightTrendPerWeek,
    proteinReferenceWeight
} from '../../lib/nutrition.js';
import { diffDays } from '../../lib/dates.js';
import { FOODS, searchFoods, bestMatch } from '../../lib/foods-db.js';

describe('Mifflin-St Jeor', () => {
    it('hombre de 30 años, 80 kg, 180 cm', () => {
        // 10*80 + 6.25*180 - 5*30 + 5 = 1780
        expect(calcBMR({ sex: 'male', weightKg: 80, heightCm: 180, age: 30 })).toBe(1780);
    });
    it('mujer de 25 años, 60 kg, 165 cm', () => {
        // 600 + 1031.25 - 125 - 161 = 1345.25
        expect(calcBMR({ sex: 'female', weightKg: 60, heightCm: 165, age: 25 })).toBeCloseTo(1345.25);
    });
    it('devuelve null con datos inválidos', () => {
        expect(calcBMR({ sex: 'male', weightKg: 0, heightCm: 180, age: 30 })).toBeNull();
        expect(calcBMR({ sex: 'male', weightKg: NaN, heightCm: 180, age: 30 })).toBeNull();
    });
    it('aplica el factor de actividad', () => {
        expect(calcTDEE(1780, 'moderate')).toBeCloseTo(2759);
        expect(calcTDEE(1780, 'desconocido')).toBeCloseTo(1780 * 1.2);
    });
});

describe('objetivos diarios', () => {
    const base = { sex: 'male', weightKg: 80, heightCm: 180, age: 30, activity: 'moderate' };

    it('mantenimiento = gasto total, macros que suman las kcal', () => {
        const t = calcTargets({ ...base, goal: 'maintain' });
        expect(t.tdee).toBe(2759);
        expect(t.calories).toBe(2760);
        expect(t.proteinG).toBe(128); // 1.6 g/kg
        const kcalFromMacros = t.proteinG * 4 + t.carbsG * 4 + t.fatG * 9;
        expect(Math.abs(kcalFromMacros - t.calories)).toBeLessThan(10);
    });

    it('déficit de 0.5 kg/semana ≈ 550 kcal/día', () => {
        const t = calcTargets({ ...base, goal: 'lose', rateKgPerWeek: 0.5 });
        expect(t.adjustment).toBe(-550);
        expect(t.calories).toBe(2210);
        expect(t.proteinG).toBe(160); // 2 g/kg
    });

    it('limita el déficit al 25 % del gasto', () => {
        const t = calcTargets({ ...base, goal: 'lose', rateKgPerWeek: 1 });
        expect(t.adjustment).toBe(-Math.round(2759 * 0.25));
        expect(t.warnings.length).toBeGreaterThan(0);
    });

    it('nunca baja del mínimo de seguridad', () => {
        const t = calcTargets({ sex: 'female', weightKg: 45, heightCm: 150, age: 70, activity: 'sedentary', goal: 'lose', rateKgPerWeek: 1 });
        expect(t.calories).toBeGreaterThanOrEqual(1200);
        expect(t.carbsG).toBeGreaterThanOrEqual(0);
    });

    it('superávit para ganar masa', () => {
        const t = calcTargets({ ...base, goal: 'gain', rateKgPerWeek: 0.25 });
        expect(t.adjustment).toBe(275);
        expect(t.proteinG).toBe(144);
    });

    it('proteína calculada sobre peso ajustado con IMC > 30', () => {
        expect(proteinReferenceWeight(120, 175)).toBeCloseTo(25 * 1.75 * 1.75);
        expect(proteinReferenceWeight(70, 175)).toBe(70);
    });

    it('agua 35 ml/kg', () => {
        expect(calcTargets({ ...base, goal: 'maintain' }).waterMl).toBe(2800);
    });

    it('objetivos personalizados sustituyen solo los campos válidos', () => {
        const t = calcTargets({ ...base, goal: 'maintain' });
        const m = mergeTargets(t, { calories: 2000, proteinG: '', fatG: -3 });
        expect(m.calories).toBe(2000);
        expect(m.proteinG).toBe(t.proteinG);
        expect(m.fatG).toBe(t.fatG);
        expect(m.custom).toBe(true);
    });
});

describe('cálculo de raciones', () => {
    it('escala por gramos', () => {
        const n = nutrientsFor({ kcal: 130, protein: 2.7, carbs: 28.2, fat: 0.3, fiber: 0.4 }, 150);
        expect(n.kcal).toBeCloseTo(195);
        expect(n.carbs).toBeCloseTo(42.3);
    });
    it('suma entradas', () => {
        const t = sumEntries([
            { per100: { kcal: 100, protein: 10, carbs: 0, fat: 0, fiber: 0 }, grams: 200 },
            { per100: { kcal: 50, protein: 0, carbs: 10, fat: 0, fiber: 1 }, grams: 50 }
        ]);
        expect(t).toEqual({ kcal: 225, protein: 20, carbs: 5, fat: 0, fiber: 0.5 });
    });
    it('estado calórico del día', () => {
        expect(calorieStatus(0, 2000)).toBe('empty');
        expect(calorieStatus(1700, 2000)).toBe('under');
        expect(calorieStatus(2000, 2000)).toBe('good');
        expect(calorieStatus(2300, 2000)).toBe('over');
    });
    it('reparto de energía entre macros suma 100 %', () => {
        const s = macroEnergySplit({ protein: 100, carbs: 200, fat: 50 });
        expect(s.protein + s.carbs + s.fat).toBeCloseTo(100);
        expect(s.fat).toBeCloseTo((450 / 1650) * 100);
    });
    it('IMC', () => {
        expect(calcBMI(80, 180)).toBeCloseTo(24.69, 1);
    });
});

describe('validación de valores por 100 g', () => {
    it('acepta valores válidos', () => {
        expect(validatePer100({ kcal: 100, protein: 10, carbs: 10, fat: 2, fiber: 1 })).toEqual([]);
    });
    it('rechaza macros imposibles', () => {
        expect(validatePer100({ kcal: 500, protein: 60, carbs: 50, fat: 10 }).length).toBeGreaterThan(0);
        expect(validatePer100({ kcal: -1, protein: 1, carbs: 1, fat: 1 }).length).toBeGreaterThan(0);
        expect(validatePer100({ kcal: 450, protein: 30, carbs: 10, fat: 30, fiber: 40 }).length).toBeGreaterThan(0);
    });
    it('acepta etiquetas europeas en las que la fibra supera a los hidratos (no se incluye en ellos)', () => {
        // Semillas de chía según etiqueta UE: hidratos 8 g, fibra 34 g
        expect(validatePer100({ kcal: 486, protein: 17, carbs: 8, fat: 31, fiber: 34 })).toEqual([]);
    });
    it('detecta kcal incoherentes con los macros', () => {
        expect(checkEnergyConsistency({ kcal: 400, protein: 10, carbs: 10, fat: 1 }).ok).toBe(false);
        expect(checkEnergyConsistency({ kcal: 165, protein: 31, carbs: 0, fat: 3.6 }).ok).toBe(true);
    });
});

describe('base de datos de alimentos', () => {
    it('ids únicos', () => {
        const ids = FOODS.map((f) => f.id);
        expect(new Set(ids).size).toBe(ids.length);
    });
    it.each(FOODS.map((f) => [f.name, f]))('%s es coherente (Atwater ± 20 %)', (_name, f) => {
        expect(validatePer100(f.per100)).toEqual([]);
        const alcoholKcal = (f.alcohol ?? 0) * 7;
        const expected = f.per100.protein * 4 + f.per100.carbs * 4 + f.per100.fat * 9 + alcoholKcal;
        expect(Math.abs(f.per100.kcal - expected)).toBeLessThanOrEqual(Math.max(15, expected * 0.2));
        expect(f.serving.grams).toBeGreaterThan(0);
    });
    it('búsqueda sin tildes y por alias', () => {
        expect(searchFoods('platano')[0].id).toBe('platano');
        expect(searchFoods('Plátano')[0].id).toBe('platano');
        expect(searchFoods('banana')[0].id).toBe('platano');
        expect(searchFoods('pollo').map((f) => f.id)).toContain('pollo-pechuga');
        expect(searchFoods('arroz integral')[0].id).toBe('arroz-integral');
        expect(searchFoods('')).toEqual([]);
    });
    it('mejor coincidencia para nombres libres', () => {
        expect(bestMatch('arroz blanco')?.id).toMatch(/arroz/);
        expect(bestMatch('xyz')).toBeNull();
    });
});

describe('tendencias', () => {
    it('media móvil', () => {
        const s = movingAverage([{ value: 1 }, { value: 2 }, { value: 3 }], 2);
        expect(s.map((p) => p.avg)).toEqual([1, 1.5, 2.5]);
    });
    it('pendiente semanal de peso', () => {
        const series = [
            { date: '2026-01-01', value: 80 },
            { date: '2026-01-08', value: 79.5 },
            { date: '2026-01-15', value: 79 }
        ];
        expect(weightTrendPerWeek(series, diffDays)).toBeCloseTo(-0.5);
        expect(weightTrendPerWeek(series.slice(0, 1), diffDays)).toBeNull();
    });
});
