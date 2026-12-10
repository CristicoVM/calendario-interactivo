// Recomendador de entrenamiento de fuerza basado en reglas: elige el tipo de
// sesión (empuje, tirón, pierna o cuerpo completo) según el volumen de los
// últimos 7 días y la recuperación de cada grupo, y propone ejercicios
// compatibles con el material disponible.

import { addDays, diffDays } from './dates.js';
import { GUIDE, prescription } from './exercise-guide.js';
import { MUSCLES, getExercise } from './training.js';

export const PLACES = [
    { id: 'gym', label: 'Gimnasio', equipment: ['Barra', 'Mancuernas', 'Polea', 'Máquina', 'Peso corporal', 'Accesorio'] },
    { id: 'dumbbells', label: 'Casa con mancuernas', equipment: ['Mancuernas', 'Peso corporal', 'Accesorio'] },
    { id: 'bodyweight', label: 'Sin material', equipment: ['Peso corporal'] }
];

export const DAYS = {
    push: { label: 'Empuje (pecho, hombro y tríceps)', short: 'Empuje', muscles: ['chest', 'shoulders', 'triceps'] },
    pull: { label: 'Tirón (espalda y bíceps)', short: 'Tirón', muscles: ['back', 'biceps'] },
    legs: { label: 'Pierna (cuádriceps, isquios, glúteo y gemelo)', short: 'Pierna', muscles: ['quads', 'hamstrings', 'glutes', 'calves'] },
    full: { label: 'Cuerpo completo', short: 'Cuerpo completo', muscles: ['quads', 'chest', 'back', 'hamstrings', 'shoulders', 'core'] }
};

const WEEKLY_TARGET = { chest: 10, back: 10, shoulders: 10, quads: 10, hamstrings: 8, glutes: 8, biceps: 6, triceps: 6, calves: 6, core: 6 };
const PER_MUSCLE = { chest: 2, back: 2, quads: 2, shoulders: 2, hamstrings: 1, glutes: 1, biceps: 1, triceps: 1, calves: 1, core: 1 };
const RECOVERY_DAYS = 2;

const muscleOf = (ex) => ex.muscle ?? getExercise(ex.exerciseId)?.muscle ?? 'core';
const isDone = (s) => s.done !== false && (Number(s.reps) || 0) > 0;

/** Series de los últimos 7 días y último día entrenado, por grupo muscular. */
export function muscleStatus(workouts, today) {
    const from = addDays(today, -6);
    const sets7 = {};
    const lastDate = {};
    for (const w of workouts) {
        if (w.type !== 'strength' || w.date > today) continue;
        for (const ex of w.exercises ?? []) {
            const m = muscleOf(ex);
            const n = (ex.sets ?? []).filter(isDone).length;
            if (!n) continue;
            if (w.date >= from) sets7[m] = (sets7[m] || 0) + n;
            if (!lastDate[m] || w.date > lastDate[m]) lastDate[m] = w.date;
        }
    }
    const recovered = {};
    for (const m of Object.keys(MUSCLES)) recovered[m] = !lastDate[m] || diffDays(lastDate[m], today) >= RECOVERY_DAYS;
    return { sets7, lastDate, recovered };
}

function chooseDay(status, strengthSessions28) {
    if (strengthSessions28 < 4) return 'full';
    let best = null;
    for (const [id, day] of Object.entries(DAYS)) {
        if (id === 'full') continue;
        let score = 0;
        for (const m of day.muscles) {
            const deficit = Math.max(0, (WEEKLY_TARGET[m] ?? 8) - (status.sets7[m] || 0));
            score += deficit * (status.recovered[m] ? 1 : 0.15);
        }
        score /= day.muscles.length;
        if (!best || score > best.score) best = { id, score };
    }
    return best.score < 1 ? 'full' : best.id;
}

/**
 * Propone una sesión. Opciones: place ('gym' | 'dumbbells' | 'bodyweight'),
 * goal ('lose' | 'maintain' | 'gain'), day para forzar un tipo de sesión, o
 * muscles: lista de músculos elegidos por el usuario (sesión a medida).
 */
export function recommendWorkout(workouts, today, { place = 'gym', goal = 'maintain', day: forcedDay, muscles: chosen } = {}) {
    const placeDef = PLACES.find((p) => p.id === place) ?? PLACES[0];
    const allowed = (ex) => placeDef.equipment.includes(ex.equipment) || (place === 'bodyweight' && ex.bodyweightOk) || (place === 'dumbbells' && ex.equipment === 'Peso corporal');
    const status = muscleStatus(workouts, today);
    const since = addDays(today, -27);
    const strength = workouts.filter((w) => w.type === 'strength' && w.date >= since && w.date <= today);
    const custom = (chosen ?? []).filter((m) => MUSCLES[m]);
    const dayId = custom.length ? 'custom' : (forcedDay ?? chooseDay(status, strength.length));
    const day = custom.length ? customDay(custom) : DAYS[dayId];

    // Historial por ejercicio: veces hecho, última fecha y última serie
    const hist = {};
    for (const w of [...workouts].filter((w) => w.type === 'strength' && w.date <= today).sort((a, b) => a.date.localeCompare(b.date))) {
        for (const ex of w.exercises ?? []) {
            if (!ex.exerciseId) continue;
            const done = (ex.sets ?? []).filter(isDone);
            if (!done.length) continue;
            const h = (hist[ex.exerciseId] ??= { count: 0 });
            h.count++;
            h.date = w.date;
            const top = done.reduce((a, b) => ((Number(b.weightKg) || 0) > (Number(a.weightKg) || 0) ? b : a));
            h.last = { weightKg: Number(top.weightKg) || 0, reps: Number(top.reps) || 0 };
        }
    }

    const muscles = [...day.muscles];
    if (dayId !== 'full' && dayId !== 'custom' && (status.sets7.core || 0) < 6) muscles.push('core');
    // A medida: pocas zonas → más ejercicios por zona (sesión de unas 14-20 series).
    const perCustom = custom.length <= 2 ? 3 : custom.length <= 4 ? 2 : 1;

    const items = [];
    const usedFamilies = new Set();
    for (const m of muscles) {
        const n = dayId === 'full' ? 1 : dayId === 'custom' ? perCustom : (PER_MUSCLE[m] ?? 1);
        const candidates = GUIDE.filter((e) => e.muscle === m && allowed(e))
            .map((e) => {
                const h = hist[e.id];
                let score = e.compound ? 2 : 0;
                if (h) score += 1; // conocido: permite progresar
                if (h && diffDays(h.date, today) <= 3) score -= 1.5; // variedad
                if (place === 'bodyweight' && e.equipment !== 'Peso corporal') score -= 0.5;
                if (m === 'back' && e.id === 'encogimientos') score -= 2;
                return { e, score };
            })
            .sort((a, b) => b.score - a.score || a.e.name.localeCompare(b.e.name, 'es'));
        let picked = 0;
        for (const { e } of candidates) {
            if (picked >= n) break;
            if (usedFamilies.has(e.family)) continue;
            usedFamilies.add(e.family);
            picked++;
            items.push({ exercise: e, ...prescription(e, goal), last: hist[e.id]?.last ?? null });
        }
    }

    const focus = day.muscles.filter((m) => (status.sets7[m] || 0) < (WEEKLY_TARGET[m] ?? 8));
    let reason;
    if (dayId === 'custom') {
        const tired = custom.filter((m) => !status.recovered[m]).map((m) => MUSCLES[m].toLowerCase());
        reason = `Rutina con los músculos que has marcado.${tired.length ? ` Ojo: ${tired.length > 1 ? `${tired.slice(0, -1).join(', ')} y ${tired.at(-1)}` : tired[0]} ${tired.length > 1 ? 'se entrenaron' : 'se entrenó'} hace menos de 48 h; baja un poco la carga.` : ''}`;
    } else if (dayId === 'full' && strength.length < 4) reason = 'Con pocas sesiones registradas, lo más eficaz es trabajar todo el cuerpo en cada entreno.';
    else if (dayId === 'full') reason = 'Has cubierto bien el volumen de la semana: una sesión de cuerpo completo mantiene el estímulo sin sobrecargar.';
    else {
        const parts = focus.slice(0, 3).map((m) => `${MUSCLES[m].toLowerCase()} (${status.sets7[m] || 0} series esta semana)`);
        reason = parts.length ? `Te faltan series de ${parts.join(', ')} y esos músculos ya están recuperados.` : `Es el grupo que lleva más tiempo sin trabajarse.`;
    }
    const totalSets = items.reduce((s, i) => s + i.sets, 0);
    return { dayId, day, reason, items, totalSets, estMinutes: Math.round(totalSets * 2.6 + 8), status };
}

function customDay(muscles) {
    const names = muscles.map((m) => MUSCLES[m]);
    const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} y ${names.at(-1)}` : names[0];
    return { label: `A tu medida: ${list.toLowerCase()}`, short: 'A medida', muscles };
}

/** Convierte una recomendación en una plantilla de entrenamiento para la hoja de registro. */
export function recommendationToWorkout(rec) {
    return {
        type: 'strength',
        title: rec.day.short,
        durationMin: rec.estMinutes,
        rpe: 7,
        notes: '',
        exercises: rec.items.map((i) => {
            const reps = Number.parseInt(String(i.reps), 10) || 10;
            return {
                exerciseId: i.exercise.id,
                name: i.exercise.name,
                muscle: i.exercise.muscle,
                sets: Array.from({ length: i.sets }, () => ({ reps: i.last?.reps && /\d/.test(i.reps) ? Math.max(reps, Math.min(i.last.reps, reps + 4)) : reps, weightKg: i.last?.weightKg || '', done: false }))
            };
        })
    };
}
