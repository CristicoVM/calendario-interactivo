// Gasto energético real ("metabolismo adaptativo").
//
// Las fórmulas (Mifflin-St Jeor × factor de actividad) pueden equivocarse en
// ±10-20 % para una persona concreta. Con unas semanas de registros se puede medir
// el gasto real por balance energético:
//
//     gasto ≈ ingesta media − (cambio de peso por día × 7700 kcal/kg)
//
// El cambio de peso se obtiene con una regresión lineal sobre las pesadas, que
// filtra las oscilaciones diarias de agua; su error estándar da un margen de
// incertidumbre. Los días con muy pocas calorías registradas se excluyen porque
// casi siempre son días en los que no se apuntó todo.

import { addDays, ageFromBirthDate, diffDays } from './dates.js';
import { calcTargets, KCAL_PER_KG_BODY_WEIGHT, sumEntries } from './nutrition.js';
import { weightOn } from './state.js';

export const ADAPTIVE_REQUIREMENTS = { loggedDays: 10, weighIns: 4, weightSpanDays: 10 };

function formulaTargets(state, today, extra = {}) {
    const p = state.profile;
    const weightKg = weightOn(state, today);
    if (!p || !weightKg) return null;
    return calcTargets({ ...p, weightKg, age: ageFromBirthDate(p.birthDate, today), ...extra });
}

/** Regresión lineal simple: pendiente, error estándar de la pendiente y R². */
export function linearTrend(points) {
    const n = points.length;
    if (n < 2) return null;
    const mx = points.reduce((a, p) => a + p.x, 0) / n;
    const my = points.reduce((a, p) => a + p.y, 0) / n;
    let sxx = 0;
    let sxy = 0;
    let syy = 0;
    for (const p of points) {
        sxx += (p.x - mx) ** 2;
        sxy += (p.x - mx) * (p.y - my);
        syy += (p.y - my) ** 2;
    }
    if (sxx === 0) return null;
    const slope = sxy / sxx;
    const intercept = my - slope * mx;
    const sse = points.reduce((a, p) => a + (p.y - (intercept + slope * p.x)) ** 2, 0);
    const se = n > 2 ? Math.sqrt(sse / (n - 2) / sxx) : Infinity;
    return { slope, intercept, se, r2: syy > 0 ? 1 - sse / syy : 1 };
}

/**
 * @returns {{
 *   status: 'ok' | 'insufficient' | 'incoherent' | 'no-profile',
 *   observed?: number, formula?: number, diff?: number, margin?: number,
 *   confidence?: 'alta' | 'media' | 'baja', avgIntake?: number, trendKgPerWeek?: number,
 *   loggedDays: number, excludedDays: number, weighIns: number, weightSpanDays: number,
 *   days: number, start: string, end: string
 * }}
 */
export function estimateExpenditure(state, today, { days = 28 } = {}) {
    const formula = formulaTargets(state, today);
    const start = addDays(today, -days);
    const end = addDays(today, -1); // el día de hoy aún no ha terminado
    const base = { loggedDays: 0, excludedDays: 0, weighIns: 0, weightSpanDays: 0, days, start, end };
    if (!formula) return { ...base, status: 'no-profile' };

    const byDate = new Map();
    for (const m of state.meals) {
        if (m.date < start || m.date > end) continue;
        if (!byDate.has(m.date)) byDate.set(m.date, []);
        byDate.get(m.date).push(m);
    }
    const minPlausible = Math.max(800, formula.tdee * 0.45);
    let total = 0;
    let loggedDays = 0;
    let excludedDays = 0;
    for (const entries of byDate.values()) {
        const kcal = sumEntries(entries).kcal;
        if (kcal < minPlausible) {
            excludedDays++;
            continue;
        }
        total += kcal;
        loggedDays++;
    }

    const weighIns = state.weights.filter((w) => w.date >= start && w.date <= today).sort((a, b) => a.date.localeCompare(b.date));
    const weightSpanDays = weighIns.length > 1 ? diffDays(weighIns[0].date, weighIns.at(-1).date) : 0;
    const info = { ...base, loggedDays, excludedDays, weighIns: weighIns.length, weightSpanDays, formula: formula.tdee };

    const req = ADAPTIVE_REQUIREMENTS;
    if (loggedDays < req.loggedDays || weighIns.length < req.weighIns || weightSpanDays < req.weightSpanDays) {
        return { ...info, status: 'insufficient' };
    }

    const trend = linearTrend(weighIns.map((w) => ({ x: diffDays(start, w.date), y: w.kg })));
    if (!trend) return { ...info, status: 'insufficient' };
    const avgIntake = total / loggedDays;
    const observed = avgIntake - trend.slope * KCAL_PER_KG_BODY_WEIGHT;
    const margin = Number.isFinite(trend.se) ? 1.96 * trend.se * KCAL_PER_KG_BODY_WEIGHT : Infinity;
    const result = {
        ...info,
        avgIntake: Math.round(avgIntake),
        trendKgPerWeek: Math.round(trend.slope * 7 * 100) / 100,
        observed: Math.round(observed / 10) * 10,
        // El error estándar solo recoge el ruido de la báscula; los errores al apuntar comidas no se
        // pueden medir, así que el margen mostrado nunca baja de ±100 kcal.
        margin: Number.isFinite(margin) ? Math.max(100, Math.round(margin / 10) * 10) : null,
        diff: Math.round((observed - formula.tdee) / 10) * 10
    };
    if (observed < 1000 || observed > 6000 || observed < formula.bmr * 0.75) {
        return { ...result, status: 'incoherent' };
    }
    const confidence = margin <= 250 && loggedDays >= 18 ? 'alta' : margin <= 500 ? 'media' : 'baja';
    return { ...result, status: 'ok', confidence };
}

/** Objetivos recalculados con el gasto medido (mismo objetivo y ritmo del perfil). */
export function adaptiveTargets(state, today, estimate) {
    if (estimate?.status !== 'ok') return null;
    return formulaTargets(state, today, { tdeeOverride: estimate.observed });
}

/**
 * ¿Merece la pena proponer el ajuste? Solo con confianza media o alta y si el gasto
 * medido difiere al menos 100 kcal del que usan ahora los objetivos.
 */
export function shouldSuggestAdjust(state, estimate) {
    if (estimate?.status !== 'ok' || estimate.confidence === 'baja') return false;
    const basis = state.settings?.adaptive?.tdee ?? estimate.formula;
    return Math.abs(estimate.observed - basis) >= 100;
}

/** Ajustes que aplican los objetivos adaptativos (se pueden deshacer con «Restablecer»). */
export function adaptiveSettingsPatch(targets, estimate, today) {
    return {
        customTargets: { calories: targets.calories, proteinG: targets.proteinG, carbsG: targets.carbsG, fatG: targets.fatG },
        adaptive: { tdee: estimate.observed, appliedOn: today, formula: estimate.formula }
    };
}
