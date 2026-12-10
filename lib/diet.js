// Plan nutricional: opciones del cuestionario y datos que se envían a la IA.
import { ageFromBirthDate, todayISO } from './dates.js';
import { targetsOn, weightOn } from './state.js';

export const DIET_OPTIONS = {
    dietType: [
        { value: 'omnívora', label: 'Como de todo' },
        { value: 'pescetariana', label: 'Pescetariana' },
        { value: 'vegetariana', label: 'Vegetariana' },
        { value: 'vegana', label: 'Vegana' }
    ],
    proteins: {
        animal: ['Pollo', 'Pavo', 'Ternera', 'Cerdo magro', 'Pescado blanco', 'Salmón', 'Atún', 'Huevos', 'Yogur griego', 'Queso fresco', 'Leche'],
        vegetal: ['Lentejas', 'Garbanzos', 'Frijoles / alubias', 'Tofu', 'Tempeh', 'Seitán', 'Soja texturizada', 'Edamame', 'Quinoa', 'Proteína en polvo']
    },
    vegetables: ['Brócoli', 'Espinaca', 'Lechuga', 'Tomate', 'Pimiento', 'Zanahoria', 'Calabacín', 'Champiñones', 'Coliflor', 'Judías verdes / vainitas', 'Pepino', 'Cebolla', 'Berenjena', 'Espárragos', 'Choclo / maíz'],
    carbs: ['Arroz', 'Avena', 'Pasta', 'Papa / patata', 'Camote / boniato', 'Pan integral', 'Tortilla de maíz', 'Quinoa', 'Plátano', 'Manzana', 'Frutos rojos', 'Yuca'],
    fats: ['Aceite de oliva', 'Aguacate / palta', 'Frutos secos', 'Crema de cacahuete', 'Semillas (chía, linaza)', 'Chocolate negro']
};

const ANIMAL = new Set(DIET_OPTIONS.proteins.animal);
export const NOT_FOR = {
    vegana: new Set([...ANIMAL]),
    vegetariana: new Set(['Pollo', 'Pavo', 'Ternera', 'Cerdo magro', 'Pescado blanco', 'Salmón', 'Atún']),
    pescetariana: new Set(['Pollo', 'Pavo', 'Ternera', 'Cerdo magro'])
};

export const DEFAULT_PREFS = {
    dietType: 'omnívora',
    proteins: ['Pollo', 'Huevos', 'Lentejas'],
    vegetables: ['Brócoli', 'Tomate', 'Espinaca'],
    carbs: ['Arroz', 'Avena'],
    fats: ['Aceite de oliva', 'Aguacate / palta'],
    mealsPerDay: 4,
    cookingTime: 'normal',
    budget: 'medio',
    cuisine: '',
    avoid: '',
    notes: ''
};

/** Datos que se envían a la IA: objetivos, perfil sin nombre y preferencias. */
export function buildDietInput(state, prefs, date = todayISO()) {
    const t = targetsOn(state, date);
    const p = state.profile ?? {};
    const banned = NOT_FOR[prefs.dietType];
    return {
        targets: { kcal: t?.calories ?? 2000, protein: t?.proteinG ?? 120, carbs: t?.carbsG ?? 220, fat: t?.fatG ?? 65 },
        profile: {
            sex: p.sex,
            age: p.birthDate ? ageFromBirthDate(p.birthDate, date) : undefined,
            weightKg: weightOn(state, date) ?? undefined,
            heightCm: p.heightCm ? Number(p.heightCm) : undefined,
            goal: p.goal,
            activity: p.activity
        },
        preferences: { ...prefs, proteins: banned ? prefs.proteins.filter((x) => !banned.has(x)) : prefs.proteins }
    };
}

/** Convierte una opción del plan en un registro del diario. */
export function optionToMeal(option, mealType, date) {
    const sum = option.ingredients.reduce((a, i) => a + (Number(i.grams) || 0), 0);
    // Por si la IA da pesos en crudo menores que los macros: nunca más de 100 g de macros por 100 g.
    const grams = Math.max(1, Math.round(sum), Math.ceil(option.protein + option.carbs + option.fat), Math.ceil(option.kcal / 9));
    const k = 100 / grams;
    return {
        date,
        mealType,
        name: option.title,
        grams,
        per100: { kcal: option.kcal * k, protein: option.protein * k, carbs: option.carbs * k, fat: option.fat * k, fiber: 0 },
        source: 'plan'
    };
}
