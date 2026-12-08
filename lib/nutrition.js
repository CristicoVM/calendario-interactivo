// Cálculos nutricionales. Funciones puras y deterministas: no dependen del
// almacenamiento ni de la interfaz, para poder probarlas de forma aislada.

export const KCAL_PER_KG_BODY_WEIGHT = 7700; // aproximación estándar de energía por kg de tejido corporal

export const ACTIVITY_LEVELS = [
    { id: 'sedentary', factor: 1.2, label: 'Sedentario', description: 'Trabajo de oficina, casi sin ejercicio' },
    { id: 'light', factor: 1.375, label: 'Ligero', description: 'Ejercicio suave 1–3 días/semana' },
    { id: 'moderate', factor: 1.55, label: 'Moderado', description: 'Ejercicio moderado 3–5 días/semana' },
    { id: 'active', factor: 1.725, label: 'Activo', description: 'Ejercicio intenso 6–7 días/semana' },
    { id: 'very_active', factor: 1.9, label: 'Muy activo', description: 'Trabajo físico + entrenamiento diario' }
];

export const GOALS = [
    { id: 'lose', label: 'Perder grasa', rates: [0.25, 0.5, 0.75, 1], defaultRate: 0.5 },
    { id: 'maintain', label: 'Mantener peso', rates: [0], defaultRate: 0 },
    { id: 'gain', label: 'Ganar músculo', rates: [0.25, 0.5], defaultRate: 0.25 }
];

export const MEAL_TYPES = [
    { id: 'breakfast', label: 'Desayuno' },
    { id: 'lunch', label: 'Almuerzo' },
    { id: 'dinner', label: 'Cena' },
    { id: 'snack', label: 'Snacks' }
];

export const NUTRIENT_KEYS = ['kcal', 'protein', 'carbs', 'fat', 'fiber'];

const PROTEIN_PER_KG = { lose: 2.0, maintain: 1.6, gain: 1.8 };
const FAT_SHARE = 0.27;
const MIN_CALORIES = { female: 1200, male: 1500 };
const MAX_DEFICIT_SHARE = 0.25;
const MAX_SURPLUS_SHARE = 0.15;

export function getActivity(id) {
    return ACTIVITY_LEVELS.find((a) => a.id === id) ?? ACTIVITY_LEVELS[0];
}

export function getGoal(id) {
    return GOALS.find((g) => g.id === id) ?? GOALS[1];
}

export function mealTypeLabel(id) {
    return MEAL_TYPES.find((m) => m.id === id)?.label ?? id;
}

/** Sugiere el tipo de comida según la hora local. */
export function suggestMealType(date = new Date()) {
    const h = date.getHours();
    if (h >= 5 && h < 11) return 'breakfast';
    if (h >= 11 && h < 16) return 'lunch';
    if (h >= 19 || h < 2) return 'dinner';
    return 'snack';
}

/** Tasa metabólica basal (Mifflin-St Jeor), en kcal/día. */
export function calcBMR({ sex, weightKg, heightCm, age }) {
    if (![weightKg, heightCm, age].every((v) => Number.isFinite(v) && v > 0)) return null;
    const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
    return sex === 'female' ? base - 161 : base + 5;
}

export function calcTDEE(bmr, activityId) {
    if (!Number.isFinite(bmr)) return null;
    return bmr * getActivity(activityId).factor;
}

export function calcBMI(weightKg, heightCm) {
    if (!(weightKg > 0 && heightCm > 0)) return null;
    const m = heightCm / 100;
    return weightKg / (m * m);
}

export function bmiCategory(bmi) {
    if (!Number.isFinite(bmi)) return null;
    if (bmi < 18.5) return 'Bajo peso';
    if (bmi < 25) return 'Normal';
    if (bmi < 30) return 'Sobrepeso';
    return 'Obesidad';
}

const roundTo = (v, step) => Math.round(v / step) * step;

/**
 * Peso de referencia para la proteína. Con IMC > 30 se usa el peso equivalente a
 * IMC 25, para no recomendar cantidades de proteína desproporcionadas.
 */
export function proteinReferenceWeight(weightKg, heightCm) {
    const bmi = calcBMI(weightKg, heightCm);
    if (bmi && bmi > 30) {
        const m = heightCm / 100;
        return 25 * m * m;
    }
    return weightKg;
}

/**
 * Objetivos diarios a partir del perfil.
 * @param {object} p { sex, age, heightCm, weightKg, activity, goal, rateKgPerWeek }
 */
export function calcTargets(p) {
    const warnings = [];
    const bmr = calcBMR(p);
    if (bmr == null) return null;
    // tdeeOverride: gasto medido con datos reales (lib/adaptive.js) en lugar del estimado por fórmula.
    const tdee = Number(p.tdeeOverride) > 0 ? Number(p.tdeeOverride) : calcTDEE(bmr, p.activity);
    const goal = getGoal(p.goal);
    const rate = goal.id === 'maintain' ? 0 : Math.abs(Number(p.rateKgPerWeek) || goal.defaultRate);

    let adjustment = 0;
    if (goal.id === 'lose') {
        const wanted = (rate * KCAL_PER_KG_BODY_WEIGHT) / 7;
        const maxDeficit = tdee * MAX_DEFICIT_SHARE;
        adjustment = -Math.min(wanted, maxDeficit);
        if (wanted - maxDeficit > 25) {
            warnings.push('El ritmo elegido supera un déficit prudente (25 % de tu gasto). Se ha limitado el déficit.');
        }
    } else if (goal.id === 'gain') {
        const wanted = (rate * KCAL_PER_KG_BODY_WEIGHT) / 7;
        const maxSurplus = tdee * MAX_SURPLUS_SHARE;
        adjustment = Math.min(wanted, maxSurplus);
        if (wanted - maxSurplus > 25) warnings.push('Se ha limitado el superávit al 15 % de tu gasto para minimizar la ganancia de grasa.');
    }

    let calories = tdee + adjustment;
    const floor = MIN_CALORIES[p.sex === 'female' ? 'female' : 'male'];
    if (calories < floor) {
        calories = floor;
        warnings.push(`Se ha fijado un mínimo de ${floor} kcal/día. Para déficits mayores consulta a un profesional sanitario.`);
    }
    calories = roundTo(calories, 10);

    const refWeight = proteinReferenceWeight(p.weightKg, p.heightCm);
    const proteinG = Math.round(refWeight * PROTEIN_PER_KG[goal.id]);
    const fatG = Math.round((calories * FAT_SHARE) / 9);
    let carbsG = Math.round((calories - proteinG * 4 - fatG * 9) / 4);
    if (carbsG < 50) {
        warnings.push('Los carbohidratos resultantes son muy bajos para tu objetivo calórico.');
        carbsG = Math.max(0, carbsG);
    }

    return {
        bmr: Math.round(bmr),
        tdee: Math.round(tdee),
        adjustment: Math.round(adjustment),
        calories,
        proteinG,
        carbsG,
        fatG,
        fiberG: Math.round((calories / 1000) * 14),
        waterMl: roundTo(p.weightKg * 35, 50),
        warnings
    };
}

/** Aplica objetivos personalizados (si el usuario los fijó a mano) sobre los calculados. */
export function mergeTargets(calculated, custom) {
    if (!calculated) return null;
    if (!custom) return { ...calculated, custom: false };
    const out = { ...calculated, custom: true };
    for (const k of ['calories', 'proteinG', 'carbsG', 'fatG', 'waterMl']) {
        if (Number.isFinite(custom[k]) && custom[k] > 0) out[k] = custom[k];
    }
    return out;
}

/** Nutrientes de una cantidad en gramos a partir de valores por 100 g. */
export function nutrientsFor(per100, grams) {
    const f = (Number(grams) || 0) / 100;
    const out = {};
    for (const k of NUTRIENT_KEYS) out[k] = (Number(per100?.[k]) || 0) * f;
    return out;
}

export function emptyNutrients() {
    return { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };
}

export function addNutrients(a, b) {
    const out = {};
    for (const k of NUTRIENT_KEYS) out[k] = (a[k] || 0) + (b[k] || 0);
    return out;
}

/** Totales de una lista de entradas de comida ({ per100, grams }). */
export function sumEntries(entries) {
    return entries.reduce((acc, e) => addNutrients(acc, nutrientsFor(e.per100, e.grams)), emptyNutrients());
}

/** Energía esperada según los factores de Atwater (4/4/9). */
export function atwaterKcal({ protein = 0, carbs = 0, fat = 0 }) {
    return protein * 4 + carbs * 4 + fat * 9;
}

/**
 * Comprueba que las kcal declaradas son coherentes con los macronutrientes.
 * Tolerancia: 20 % o 15 kcal (para alimentos muy poco calóricos).
 */
export function checkEnergyConsistency(per100) {
    // Si la fibra supera a los hidratos, la etiqueta sigue el criterio europeo (fibra aparte, 2 kcal/g).
    const fiber = Number(per100.fiber) || 0;
    const expected = atwaterKcal(per100) + (fiber > (Number(per100.carbs) || 0) ? fiber * 2 : 0);
    const declared = Number(per100.kcal) || 0;
    const diff = Math.abs(declared - expected);
    const ok = diff <= Math.max(15, expected * 0.2);
    return { ok, expected: Math.round(expected), declared: Math.round(declared), diff: Math.round(diff) };
}

/** Valida valores por 100 g. Devuelve lista de errores en español (vacía si es válido). */
export function validatePer100(per100) {
    const errors = [];
    for (const k of NUTRIENT_KEYS) {
        const v = per100[k];
        if (v == null || v === '') {
            if (k !== 'fiber') errors.push(`Falta el valor de ${NUTRIENT_LABELS[k].toLowerCase()}.`);
            continue;
        }
        if (!Number.isFinite(Number(v)) || Number(v) < 0) errors.push(`${NUTRIENT_LABELS[k]} debe ser un número positivo.`);
    }
    const macros = (Number(per100.protein) || 0) + (Number(per100.carbs) || 0) + (Number(per100.fat) || 0);
    if (macros > 100.5) errors.push('Proteína + carbohidratos + grasa no pueden superar 100 g por cada 100 g.');
    if ((Number(per100.kcal) || 0) > 900) errors.push('Ningún alimento supera ~900 kcal por 100 g.');
    // En las etiquetas europeas los hidratos de carbono NO incluyen la fibra (p. ej. semillas de chía:
    // 8 g de hidratos y 34 g de fibra), así que la fibra puede superarlos; lo que no puede es que
    // macronutrientes y fibra juntos pasen de 100 g.
    const fiber = Number(per100.fiber) || 0;
    if (fiber > (Number(per100.carbs) || 0) + 0.5 && macros + fiber > 100.5) {
        errors.push('Proteína, carbohidratos, grasa y fibra juntos no pueden superar 100 g por cada 100 g.');
    }
    return errors;
}

export const NUTRIENT_LABELS = {
    kcal: 'Calorías',
    protein: 'Proteína',
    carbs: 'Carbohidratos',
    fat: 'Grasa',
    fiber: 'Fibra'
};

/**
 * Estado de cumplimiento calórico de un día.
 * 'empty' sin registros; 'good' dentro de ±10 %; 'under' / 'over' fuera de rango.
 */
export function calorieStatus(consumed, target) {
    if (!consumed || consumed <= 0 || !target) return 'empty';
    const ratio = consumed / target;
    if (ratio < 0.9) return 'under';
    if (ratio > 1.1) return 'over';
    return 'good';
}

/** Reparto porcentual de energía entre macros. */
export function macroEnergySplit({ protein = 0, carbs = 0, fat = 0 }) {
    const p = protein * 4;
    const c = carbs * 4;
    const f = fat * 9;
    const total = p + c + f;
    if (total <= 0) return { protein: 0, carbs: 0, fat: 0 };
    return { protein: (p / total) * 100, carbs: (c / total) * 100, fat: (f / total) * 100 };
}

/** Media móvil simple sobre una serie [{date, value}] ordenada por fecha. */
export function movingAverage(series, window = 7) {
    return series.map((pt, i) => {
        const slice = series.slice(Math.max(0, i - window + 1), i + 1);
        const avg = slice.reduce((s, x) => s + x.value, 0) / slice.length;
        return { ...pt, avg };
    });
}

/** Pendiente de regresión lineal (unidades por día) de una serie de peso [{date, value}]. */
export function weightTrendPerWeek(series, diffDaysFn) {
    if (series.length < 2) return null;
    const x0 = series[0].date;
    const xs = series.map((p) => diffDaysFn(x0, p.date));
    const ys = series.map((p) => p.value);
    const n = xs.length;
    const mx = xs.reduce((a, b) => a + b, 0) / n;
    const my = ys.reduce((a, b) => a + b, 0) / n;
    let num = 0;
    let den = 0;
    for (let i = 0; i < n; i++) {
        num += (xs[i] - mx) * (ys[i] - my);
        den += (xs[i] - mx) ** 2;
    }
    if (den === 0) return null;
    return (num / den) * 7;
}
