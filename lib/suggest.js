// "Cierra tu día": sugiere alimentos y raciones que encajan con lo que falta para
// llegar a los objetivos del día, priorizando la proteína y sin pasarse de calorías
// ni de grasa. Funciona sin conexión, con la base de alimentos y los tuyos.

import { nutrientsFor } from './nutrition.js';

const EXCLUDED_CATEGORIES = new Set(['Grasas', 'Salsas', 'Bebidas', 'Dulces y snacks']);
const PORTIONS = [0.5, 1, 1.5, 2];
export const MIN_REMAINING_KCAL = 150;

function scorePortion(n, remaining, targetKcal, portions) {
    let score = Math.abs(n.kcal - targetKcal) / targetKcal;
    if (n.kcal > remaining.kcal + 40) score += ((n.kcal - remaining.kcal) / remaining.kcal) * 4;
    // Una sugerencia es una comida o tentempié, no todo lo que falta: la proteína objetivo
    // de una toma se limita a 45 g.
    const proteinGoal = Math.min(remaining.protein, 45);
    if (proteinGoal > 10) {
        score += (1 - Math.min(n.protein, proteinGoal) / proteinGoal) * 1.6;
        if (n.protein > proteinGoal + 20) score += (n.protein - proteinGoal - 20) / 30;
    }
    else if (n.protein > Math.max(proteinGoal, 0) + 12) score += (n.protein - Math.max(proteinGoal, 0) - 12) / 25;
    if (portions > 1.5) score += 0.2;
    const fatRoom = Math.max(remaining.fat, 0) + 4;
    if (n.fat > fatRoom) score += (n.fat - fatRoom) / 15;
    const carbRoom = Math.max(remaining.carbs, 0) + 10;
    if (n.carbs > carbRoom) score += (n.carbs - carbRoom) / 40;
    return score;
}

function reasonFor(n, remaining) {
    if (remaining.protein > 10 && n.protein >= Math.min(15, remaining.protein * 0.4)) {
        return `Aporta ${Math.round(n.protein)} g de proteína (te faltan ${Math.round(remaining.protein)} g)`;
    }
    if (remaining.carbs > 30 && n.carbs >= remaining.carbs * 0.4) return `Completa tus carbohidratos (${Math.round(n.carbs)} g)`;
    return `Encaja en tus ${Math.round(remaining.kcal)} kcal restantes`;
}

/**
 * @param remaining { kcal, protein, carbs, fat } que faltan hoy (pueden ser negativos)
 * @param foods     alimentos candidatos ({ id, name, category, per100, serving })
 * @param options   { limit, favoriteIds }  favoriteIds: alimentos que sueles comer (ligera preferencia)
 */
export function suggestFoods(remaining, foods, { limit = 3, favoriteIds = new Set() } = {}) {
    if (!remaining || remaining.kcal < MIN_REMAINING_KCAL) return [];
    const r = {
        kcal: remaining.kcal,
        protein: remaining.protein ?? 0,
        carbs: remaining.carbs ?? 0,
        fat: remaining.fat ?? 0
    };
    const targetKcal = Math.min(r.kcal, 550);
    const ranked = [];
    for (const food of foods) {
        if (EXCLUDED_CATEGORIES.has(food.category) || food.alcohol || !(food.per100?.kcal > 0)) continue;
        const serving = food.serving?.grams > 0 ? food.serving.grams : 100;
        let best = null;
        for (const m of PORTIONS) {
            const grams = Math.min(500, Math.round((serving * m) / 5) * 5);
            if (grams < 10) continue;
            const n = nutrientsFor(food.per100, grams);
            const score = scorePortion(n, r, targetKcal, m);
            if (!best || score < best.score) best = { grams, n, score, portions: m };
        }
        if (!best || best.n.kcal > r.kcal + 40) continue;
        if (favoriteIds.has(food.id)) best.score -= 0.15;
        ranked.push({ food, grams: best.grams, nutrients: best.n, portions: best.portions, score: best.score });
    }
    ranked.sort((a, b) => a.score - b.score);
    // Variedad: como mucho una sugerencia por categoría.
    const out = [];
    const used = new Set();
    for (const s of ranked) {
        if (used.has(s.food.category)) continue;
        used.add(s.food.category);
        out.push({ ...s, reason: reasonFor(s.nutrients, r) });
        if (out.length >= limit) break;
    }
    return out;
}

/** Texto de la ración: "1 filete (120 g)", "½ bol (125 g)"... */
export function portionLabel(s) {
    const serving = s.food.serving;
    if (!serving || serving.grams === 100 || !serving.name || serving.name === '100 g') return `${s.grams} g`;
    if (s.portions === 0.5) return `½ ${serving.name} (${s.grams} g)`;
    if (s.portions === 1) return `1 ${serving.name} (${s.grams} g)`;
    return `${s.grams} g (${s.portions === 1.5 ? '1½' : s.portions} × ${serving.name})`;
}
