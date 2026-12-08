// Saneado de la respuesta de la IA de reconocimiento de alimentos: los modelos
// pueden equivocarse, así que se acotan valores y se fuerza la coherencia
// energética antes de mostrar nada al usuario.
import { atwaterKcal, checkEnergyConsistency } from './nutrition.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : 0));
const r1 = (v) => Math.round(v * 10) / 10;

export function normalizeFoodItem(item) {
    const notes = [];
    let protein = clamp(item.per100?.protein, 0, 100);
    let carbs = clamp(item.per100?.carbs, 0, 100);
    let fat = clamp(item.per100?.fat, 0, 100);
    const sum = protein + carbs + fat;
    if (sum > 100) {
        // Escala proporcional para que no superen 100 g/100 g
        const f = 100 / sum;
        protein *= f;
        carbs *= f;
        fat *= f;
        notes.push('Macronutrientes ajustados (superaban 100 g por 100 g).');
    }
    const fiber = Math.min(clamp(item.per100?.fiber, 0, 100), carbs);
    let kcal = clamp(item.per100?.kcal, 0, 900);
    const check = checkEnergyConsistency({ kcal, protein, carbs, fat });
    if (!check.ok) {
        kcal = atwaterKcal({ protein, carbs, fat });
        notes.push('Calorías recalculadas a partir de los macronutrientes.');
    }
    const grams = clamp(item.estimatedGrams, 1, 3000);
    return {
        name: String(item.name || 'Alimento').trim().slice(0, 80),
        estimatedGrams: Math.round(grams),
        confidence: ['alta', 'media', 'baja'].includes(item.confidence) ? item.confidence : 'baja',
        per100: { kcal: Math.round(kcal), protein: r1(protein), carbs: r1(carbs), fat: r1(fat), fiber: r1(fiber) },
        notes: [item.notes, ...notes].filter(Boolean).join(' ').slice(0, 300)
    };
}

export function normalizeFoodAnalysis(raw) {
    const items = (raw?.items ?? []).slice(0, 15).map(normalizeFoodItem);
    return {
        isFood: Boolean(raw?.isFood) && items.length > 0,
        description: String(raw?.description ?? '').slice(0, 300),
        items,
        warnings: (raw?.warnings ?? []).map(String).slice(0, 5)
    };
}
