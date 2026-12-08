// Prepara el resumen (anónimo y compacto) que se envía a la IA para el análisis.
// No incluye el nombre del usuario ni notas libres.

import { addDays, ageFromBirthDate, dateRange, diffDays } from './dates.js';
import { analyzeTraining, MUSCLES, getActivity, workoutTypeLabel } from './training.js';
import { calorieStatus, getActivity as getActivityLevel, getGoal, sumEntries, weightTrendPerWeek } from './nutrition.js';
import { targetsOn, weightOn } from './state.js';

const r1 = (v) => (v == null ? null : Math.round(v * 10) / 10);

export function nutritionSummary(state, today, days = 28) {
    const start = addDays(today, -(days - 1));
    const targets = targetsOn(state, today);
    const byDay = {};
    for (const m of state.meals) {
        if (m.date < start || m.date > today) continue;
        (byDay[m.date] ??= []).push(m);
    }
    const logged = Object.keys(byDay).sort();
    const totals = logged.map((d) => ({ date: d, ...sumEntries(byDay[d]) }));
    const avg = (k) => (totals.length ? totals.reduce((s, t) => s + t[k], 0) / totals.length : null);
    const status = { good: 0, under: 0, over: 0 };
    for (const t of totals) {
        const s = calorieStatus(t.kcal, targetsOn(state, t.date)?.calories);
        if (s in status) status[s]++;
    }
    const proteinOk = targets ? totals.filter((t) => t.protein >= targets.proteinG * 0.9).length : 0;
    return {
        periodDays: days,
        daysLogged: logged.length,
        averagesPerLoggedDay: {
            kcal: r1(avg('kcal')),
            proteinG: r1(avg('protein')),
            carbsG: r1(avg('carbs')),
            fatG: r1(avg('fat')),
            fiberG: r1(avg('fiber'))
        },
        targets: targets
            ? { kcal: targets.calories, proteinG: targets.proteinG, carbsG: targets.carbsG, fatG: targets.fatG, tdee: targets.tdee }
            : null,
        caloriesAdherence: { dentroDeObjetivo: status.good, porDebajo: status.under, porEncima: status.over },
        daysReachingProtein: proteinOk,
        note: logged.length < days / 2 ? 'Registro de comidas incompleto: las medias solo usan los días con registros.' : undefined
    };
}

export function weightSummary(state, today, days = 28) {
    const start = addDays(today, -(days - 1));
    const series = state.weights.filter((w) => w.date >= start && w.date <= today).map((w) => ({ date: w.date, value: w.kg }));
    return {
        current: weightOn(state, today),
        entriesInPeriod: series.length,
        first: series[0] ?? null,
        last: series.at(-1) ?? null,
        trendKgPerWeek: r1(weightTrendPerWeek(series, diffDays))
    };
}

function describeWorkout(w) {
    const base = { date: w.date, type: workoutTypeLabel(w.type), durationMin: w.durationMin, rpe: w.rpe ?? undefined };
    if (w.type === 'strength') {
        base.exercises = (w.exercises ?? []).map((ex) => {
            const sets = (ex.sets ?? []).filter((s) => s.done !== false);
            return `${ex.name}: ${sets.map((s) => `${s.reps}×${s.weightKg || 0}kg`).join(', ')}`;
        });
    } else {
        base.activity = getActivity(w.activityId)?.name ?? w.activityId;
        if (w.distanceKm) base.distanceKm = w.distanceKm;
    }
    return base;
}

export function buildAnalysisInput(state, today, days = 28) {
    const p = state.profile;
    const a = analyzeTraining(state.workouts, today, days);
    const start = addDays(today, -(days - 1));
    return {
        today,
        profile: {
            sex: p.sex === 'female' ? 'mujer' : 'hombre',
            age: ageFromBirthDate(p.birthDate, today),
            heightCm: p.heightCm,
            weightKg: weightOn(state, today),
            goal: getGoal(p.goal).label,
            targetRateKgPerWeek: p.rateKgPerWeek,
            activityLevel: getActivityLevel(p.activity).label
        },
        training: {
            periodDays: days,
            sessions: a.sessions,
            sessionsPerWeek: r1(a.sessionsPerWeek),
            weeks: a.weeks.map((w) => ({ start: w.start, sessions: w.sessions, minutes: w.minutes, sets: w.sets, tonnageKg: w.tonnage })),
            avgWeeklySetsByMuscle: Object.fromEntries(Object.entries(a.weeklySets).map(([m, n]) => [MUSCLES[m] ?? m, r1(n)])),
            setsByPattern: a.pattern,
            avgRpe: r1(a.avgRpe),
            aerobicMinutesPerWeek: Math.round(a.aerobicPerWeek),
            daysSinceLastWorkout: a.daysSinceLast,
            weekStreak: a.streak,
            progressions: a.progressions.slice(0, 8).map((p) => ({ exercise: p.name, sessions: p.sessions, e1rmFrom: p.from, e1rmTo: p.to, changePct: r1(p.changePct) })),
            ruleBasedFindings: a.findings.map((f) => f.title),
            sessionsDetail: state.workouts
                .filter((w) => w.date >= start && w.date <= today)
                .sort((x, y) => x.date.localeCompare(y.date))
                .slice(-40)
                .map(describeWorkout)
        },
        nutrition: nutritionSummary(state, today, days),
        weight: weightSummary(state, today, days)
    };
}

/** Totales diarios en un rango, para gráficos. */
export function dailyTotals(state, start, end) {
    const byDay = {};
    for (const m of state.meals) {
        if (m.date < start || m.date > end) continue;
        (byDay[m.date] ??= []).push(m);
    }
    return dateRange(start, end).map((date) => ({ date, ...sumEntries(byDay[date] ?? []), logged: Boolean(byDay[date]) }));
}
