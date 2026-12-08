// Entrenamiento: biblioteca de ejercicios, gasto energético (MET) y análisis
// basado en reglas. Todo es determinista y se puede probar sin interfaz.

import { addDays, diffDays, startOfWeek, dateRange } from './dates.js';

/** Número con coma decimal (formato español) para los textos del análisis. */
const n1 = (v, d = 1) => Number(v).toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });

export const MUSCLES = {
    chest: 'Pecho',
    back: 'Espalda',
    shoulders: 'Hombros',
    biceps: 'Bíceps',
    triceps: 'Tríceps',
    quads: 'Cuádriceps',
    hamstrings: 'Isquiotibiales',
    glutes: 'Glúteos',
    calves: 'Gemelos',
    core: 'Core'
};

export const MAJOR_MUSCLES = ['chest', 'back', 'shoulders', 'quads', 'hamstrings', 'glutes'];

const PATTERN = {
    chest: 'push',
    shoulders: 'push',
    triceps: 'push',
    back: 'pull',
    biceps: 'pull',
    quads: 'legs',
    hamstrings: 'legs',
    glutes: 'legs',
    calves: 'legs',
    core: 'core'
};

// [id, nombre, músculo principal, equipamiento]
const EX = [
    ['press-banca', 'Press de banca', 'chest', 'Barra'],
    ['press-inclinado-mancuernas', 'Press inclinado con mancuernas', 'chest', 'Mancuernas'],
    ['aperturas', 'Aperturas con mancuernas', 'chest', 'Mancuernas'],
    ['fondos', 'Fondos en paralelas', 'chest', 'Peso corporal'],
    ['flexiones', 'Flexiones', 'chest', 'Peso corporal'],
    ['cruces-polea', 'Cruces en polea', 'chest', 'Polea'],
    ['dominadas', 'Dominadas', 'back', 'Peso corporal'],
    ['jalon-pecho', 'Jalón al pecho', 'back', 'Polea'],
    ['remo-barra', 'Remo con barra', 'back', 'Barra'],
    ['remo-mancuerna', 'Remo con mancuerna', 'back', 'Mancuernas'],
    ['remo-polea', 'Remo en polea baja', 'back', 'Polea'],
    ['peso-muerto', 'Peso muerto', 'back', 'Barra'],
    ['press-militar', 'Press militar', 'shoulders', 'Barra'],
    ['press-hombro-mancuernas', 'Press de hombro con mancuernas', 'shoulders', 'Mancuernas'],
    ['elevaciones-laterales', 'Elevaciones laterales', 'shoulders', 'Mancuernas'],
    ['face-pull', 'Face pull', 'shoulders', 'Polea'],
    ['curl-barra', 'Curl de bíceps con barra', 'biceps', 'Barra'],
    ['curl-mancuernas', 'Curl con mancuernas', 'biceps', 'Mancuernas'],
    ['curl-martillo', 'Curl martillo', 'biceps', 'Mancuernas'],
    ['extension-triceps-polea', 'Extensión de tríceps en polea', 'triceps', 'Polea'],
    ['press-frances', 'Press francés', 'triceps', 'Barra'],
    ['sentadilla', 'Sentadilla', 'quads', 'Barra'],
    ['sentadilla-goblet', 'Sentadilla goblet', 'quads', 'Mancuernas'],
    ['prensa', 'Prensa de piernas', 'quads', 'Máquina'],
    ['zancadas', 'Zancadas', 'quads', 'Mancuernas'],
    ['extension-cuadriceps', 'Extensión de cuádriceps', 'quads', 'Máquina'],
    ['peso-muerto-rumano', 'Peso muerto rumano', 'hamstrings', 'Barra'],
    ['curl-femoral', 'Curl femoral', 'hamstrings', 'Máquina'],
    ['hip-thrust', 'Hip thrust', 'glutes', 'Barra'],
    ['patada-gluteo', 'Patada de glúteo en polea', 'glutes', 'Polea'],
    ['gemelos-pie', 'Elevación de gemelos de pie', 'calves', 'Máquina'],
    ['plancha', 'Plancha (segundos como reps)', 'core', 'Peso corporal'],
    ['crunch', 'Crunch abdominal', 'core', 'Peso corporal'],
    ['elevacion-piernas', 'Elevación de piernas colgado', 'core', 'Peso corporal'],
    ['rueda-abdominal', 'Rueda abdominal', 'core', 'Accesorio']
];

export const EXERCISES = EX.map(([id, name, muscle, equipment]) => ({ id, name, muscle, equipment }));

export function getExercise(id) {
    return EXERCISES.find((e) => e.id === id) ?? null;
}

// Actividades no de fuerza. MET según el Compendium of Physical Activities (2011/2024).
export const ACTIVITIES = [
    { id: 'caminar', name: 'Caminar', type: 'cardio', met: 3.5, distance: true },
    { id: 'caminar-rapido', name: 'Caminar rápido', type: 'cardio', met: 4.3, distance: true },
    { id: 'correr', name: 'Correr', type: 'cardio', met: 9.8, distance: true, speedMet: true },
    { id: 'ciclismo', name: 'Ciclismo', type: 'cardio', met: 7.5, distance: true },
    { id: 'bici-estatica', name: 'Bicicleta estática', type: 'cardio', met: 6.8 },
    { id: 'eliptica', name: 'Elíptica', type: 'cardio', met: 5.0 },
    { id: 'remo-ergometro', name: 'Remo (ergómetro)', type: 'cardio', met: 7.0, distance: true },
    { id: 'natacion', name: 'Natación', type: 'cardio', met: 6.0, distance: true },
    { id: 'hiit', name: 'HIIT / circuito', type: 'cardio', met: 8.0 },
    { id: 'comba', name: 'Saltar a la comba', type: 'cardio', met: 11.0 },
    { id: 'senderismo', name: 'Senderismo', type: 'cardio', met: 6.0, distance: true },
    { id: 'futbol', name: 'Fútbol', type: 'sport', met: 7.0 },
    { id: 'baloncesto', name: 'Baloncesto', type: 'sport', met: 6.5 },
    { id: 'tenis', name: 'Tenis', type: 'sport', met: 7.3 },
    { id: 'padel', name: 'Pádel', type: 'sport', met: 6.0 },
    { id: 'artes-marciales', name: 'Artes marciales / boxeo', type: 'sport', met: 7.8 },
    { id: 'baile', name: 'Baile', type: 'sport', met: 5.0 },
    { id: 'yoga', name: 'Yoga', type: 'mobility', met: 2.5 },
    { id: 'pilates', name: 'Pilates', type: 'mobility', met: 3.0 },
    { id: 'estiramientos', name: 'Estiramientos / movilidad', type: 'mobility', met: 2.3 }
];

export const WORKOUT_TYPES = [
    { id: 'strength', label: 'Fuerza' },
    { id: 'cardio', label: 'Cardio' },
    { id: 'sport', label: 'Deporte' },
    { id: 'mobility', label: 'Movilidad' }
];

export function workoutTypeLabel(id) {
    return WORKOUT_TYPES.find((t) => t.id === id)?.label ?? id;
}

export function getActivity(id) {
    return ACTIVITIES.find((a) => a.id === id) ?? null;
}

// Correr: MET según velocidad (km/h), interpolación lineal sobre el Compendium.
const RUN_TABLE = [
    [6.4, 6.0],
    [8.0, 8.3],
    [9.7, 9.8],
    [11.3, 11.0],
    [12.9, 11.8],
    [14.5, 12.8],
    [16.1, 14.5],
    [17.7, 16.0],
    [19.3, 19.0]
];

export function runningMet(speedKmh) {
    if (!(speedKmh > 0)) return 9.8;
    if (speedKmh <= RUN_TABLE[0][0]) return RUN_TABLE[0][1];
    for (let i = 1; i < RUN_TABLE.length; i++) {
        const [x1, y1] = RUN_TABLE[i];
        const [x0, y0] = RUN_TABLE[i - 1];
        if (speedKmh <= x1) return y0 + ((speedKmh - x0) / (x1 - x0)) * (y1 - y0);
    }
    return RUN_TABLE[RUN_TABLE.length - 1][1];
}

export function strengthMet(rpe) {
    if (!rpe || rpe <= 5) return 3.5;
    if (rpe <= 7) return 5.0;
    return 6.0;
}

/** MET efectivo de un entrenamiento. */
export function workoutMet(w) {
    if (w.type === 'strength') return strengthMet(w.rpe);
    const act = getActivity(w.activityId);
    if (!act) return 4.0;
    if (act.speedMet && w.distanceKm > 0 && w.durationMin > 0) {
        return runningMet(w.distanceKm / (w.durationMin / 60));
    }
    return act.met;
}

/**
 * Calorías activas estimadas (MET neto: se descuenta el gasto en reposo, 1 MET,
 * que ya está incluido en el gasto diario). kcal = (MET − 1) × kg × horas.
 */
export function estimateWorkoutKcal(w, weightKg) {
    if (!(w.durationMin > 0) || !(weightKg > 0)) return 0;
    const met = workoutMet(w);
    return Math.round(Math.max(0, met - 1) * weightKg * (w.durationMin / 60));
}

/** 1RM estimado (Epley). Solo es fiable entre 1 y 12 repeticiones. */
export function estimate1RM(weightKg, reps) {
    if (!(weightKg > 0) || !(reps > 0) || reps > 12) return null;
    if (reps === 1) return weightKg;
    return weightKg * (1 + reps / 30);
}

const isDone = (s) => s.done !== false && (Number(s.reps) || 0) > 0;

/** Series completadas por grupo muscular, tonelaje y nº de series de un entrenamiento. */
export function workoutVolume(w) {
    const setsByMuscle = {};
    let tonnage = 0;
    let sets = 0;
    if (w.type !== 'strength') return { setsByMuscle, tonnage, sets };
    for (const ex of w.exercises ?? []) {
        const muscle = ex.muscle ?? getExercise(ex.exerciseId)?.muscle ?? 'core';
        for (const s of ex.sets ?? []) {
            if (!isDone(s)) continue;
            sets++;
            setsByMuscle[muscle] = (setsByMuscle[muscle] || 0) + 1;
            tonnage += (Number(s.reps) || 0) * (Number(s.weightKg) || 0);
        }
    }
    return { setsByMuscle, tonnage, sets };
}

/** Mejor serie (por 1RM estimado) de un ejercicio dentro de un entrenamiento. */
export function bestSet(ex) {
    let best = null;
    for (const s of ex.sets ?? []) {
        if (!isDone(s)) continue;
        const e = estimate1RM(Number(s.weightKg), Number(s.reps));
        if (e && (!best || e > best.e1rm)) best = { weightKg: Number(s.weightKg), reps: Number(s.reps), e1rm: e };
    }
    return best;
}

/** Historial de 1RM estimado por ejercicio: { [exerciseKey]: { name, points: [{date, e1rm, weightKg, reps}] } } */
export function exerciseHistory(workouts) {
    const out = {};
    const sorted = [...workouts].filter((w) => w.type === 'strength').sort((a, b) => a.date.localeCompare(b.date));
    for (const w of sorted) {
        for (const ex of w.exercises ?? []) {
            const key = ex.exerciseId || `custom:${ex.name}`;
            const b = bestSet(ex);
            if (!b) continue;
            out[key] ??= { name: ex.name, muscle: ex.muscle ?? getExercise(ex.exerciseId)?.muscle, points: [] };
            const prev = out[key].points.at(-1);
            if (prev && prev.date === w.date) {
                if (b.e1rm > prev.e1rm) Object.assign(prev, b);
            } else {
                out[key].points.push({ date: w.date, ...b });
            }
        }
    }
    return out;
}

/** Racha de semanas consecutivas (hasta la actual) con al menos un entrenamiento. */
export function weekStreak(workouts, today) {
    const weeks = new Set(workouts.map((w) => startOfWeek(w.date)));
    let cur = startOfWeek(today);
    // La semana actual cuenta si ya tiene entreno; si no, se empieza por la anterior.
    if (!weeks.has(cur)) cur = addDays(cur, -7);
    let streak = 0;
    while (weeks.has(cur)) {
        streak++;
        cur = addDays(cur, -7);
    }
    return streak;
}

/**
 * Análisis de las últimas `days` jornadas (por defecto 28) basado en reglas
 * reconocidas: frecuencia, volumen semanal por músculo (10–20 series),
 * equilibrio empuje/tirón, progresión de cargas, esfuerzo percibido y
 * recomendación de actividad aeróbica (150 min/semana).
 */
export function analyzeTraining(allWorkouts, today, days = 28) {
    const start = addDays(today, -(days - 1));
    const workouts = allWorkouts.filter((w) => w.date >= start && w.date <= today);
    const weeksInPeriod = days / 7;
    const findings = [];

    const weeks = [];
    for (let i = 0; i < weeksInPeriod; i++) {
        const ws = addDays(start, i * 7);
        const we = addDays(ws, 6);
        const ww = workouts.filter((w) => w.date >= ws && w.date <= we);
        weeks.push({
            start: ws,
            end: we,
            sessions: ww.length,
            minutes: ww.reduce((s, w) => s + (Number(w.durationMin) || 0), 0),
            sets: ww.reduce((s, w) => s + workoutVolume(w).sets, 0),
            tonnage: Math.round(ww.reduce((s, w) => s + workoutVolume(w).tonnage, 0)),
            kcal: ww.reduce((s, w) => s + (Number(w.kcal) || 0), 0)
        });
    }

    const totalSets = {};
    let tonnage = 0;
    let rpeSum = 0;
    let rpeN = 0;
    let aerobicMin = 0;
    for (const w of workouts) {
        const v = workoutVolume(w);
        tonnage += v.tonnage;
        for (const [m, n] of Object.entries(v.setsByMuscle)) totalSets[m] = (totalSets[m] || 0) + n;
        if (w.rpe) {
            rpeSum += Number(w.rpe);
            rpeN++;
        }
        if (w.type === 'cardio' || w.type === 'sport') aerobicMin += Number(w.durationMin) || 0;
    }
    const weeklySets = Object.fromEntries(Object.entries(totalSets).map(([m, n]) => [m, n / weeksInPeriod]));
    const sessionsPerWeek = workouts.length / weeksInPeriod;
    const avgRpe = rpeN ? rpeSum / rpeN : null;
    const aerobicPerWeek = aerobicMin / weeksInPeriod;
    const strengthSessions = workouts.filter((w) => w.type === 'strength').length;

    const sortedDates = workouts.map((w) => w.date).sort();
    const lastAny = allWorkouts.map((w) => w.date).filter((d) => d <= today).sort().at(-1) ?? null;
    const daysSinceLast = lastAny ? diffDays(lastAny, today) : null;
    const activeWeeks = weeks.filter((w) => w.sessions > 0).length;

    const pattern = { push: 0, pull: 0, legs: 0, core: 0 };
    for (const [m, n] of Object.entries(totalSets)) pattern[PATTERN[m] ?? 'core'] += n;
    const allSets = Object.values(totalSets).reduce((a, b) => a + b, 0);

    // Progresión por ejercicio (dentro del periodo)
    const history = exerciseHistory(workouts);
    const progressions = Object.entries(history)
        .filter(([, h]) => h.points.length >= 2)
        .map(([key, h]) => {
            const first = h.points[0];
            const last = h.points.at(-1);
            return {
                key,
                name: h.name,
                sessions: h.points.length,
                from: Math.round(first.e1rm * 10) / 10,
                to: Math.round(last.e1rm * 10) / 10,
                changePct: ((last.e1rm - first.e1rm) / first.e1rm) * 100,
                spanDays: diffDays(first.date, last.date)
            };
        })
        .sort((a, b) => b.sessions - a.sessions);

    // ——— Reglas ———
    if (workouts.length === 0) {
        findings.push({
            level: 'info',
            title: 'Sin entrenamientos registrados',
            detail: `No hay entrenamientos en los últimos ${days} días. Registra tus sesiones para obtener un análisis.`
        });
    } else {
        if (sessionsPerWeek >= 3) {
            findings.push({ level: 'positive', title: 'Buena frecuencia', detail: `Entrenas una media de ${n1(sessionsPerWeek, 1)} sesiones por semana.` });
        } else if (sessionsPerWeek < 2) {
            findings.push({
                level: 'warning',
                title: 'Frecuencia baja',
                detail: `Media de ${n1(sessionsPerWeek, 1)} sesiones/semana. Con 2–3 sesiones semanales de fuerza se obtienen la mayoría de los beneficios.`
            });
        }
        if (activeWeeks === weeksInPeriod) {
            findings.push({ level: 'positive', title: 'Constancia', detail: `Has entrenado todas las semanas del periodo.` });
        } else if (activeWeeks <= weeksInPeriod / 2) {
            findings.push({ level: 'warning', title: 'Poca regularidad', detail: `Solo ${activeWeeks} de ${weeksInPeriod} semanas tienen algún entrenamiento.` });
        }

        if (strengthSessions > 0) {
            const low = MAJOR_MUSCLES.filter((m) => (weeklySets[m] || 0) < 10);
            const untrained = MAJOR_MUSCLES.filter((m) => !weeklySets[m]);
            const high = Object.entries(weeklySets).filter(([, n]) => n > 25).map(([m]) => m);
            if (untrained.length) {
                findings.push({
                    level: 'warning',
                    title: 'Grupos musculares sin trabajar',
                    detail: `No hay series registradas de: ${untrained.map((m) => MUSCLES[m]).join(', ')}.`
                });
            }
            const lowTrained = low.filter((m) => !untrained.includes(m));
            if (lowTrained.length) {
                findings.push({
                    level: 'info',
                    title: 'Volumen por debajo de 10 series/semana',
                    detail: `${lowTrained.map((m) => `${MUSCLES[m]} (${n1(weeklySets[m], 1)})`).join(', ')}. Para hipertrofia se suelen recomendar 10–20 series semanales por grupo.`
                });
            }
            if (high.length) {
                findings.push({
                    level: 'warning',
                    title: 'Volumen muy alto',
                    detail: `${high.map((m) => MUSCLES[m]).join(', ')} superan 25 series/semana; vigila la recuperación.`
                });
            }
            if (pattern.push > 0 && pattern.pull > 0) {
                const ratio = pattern.push / pattern.pull;
                if (ratio > 1.5) findings.push({ level: 'warning', title: 'Desequilibrio empuje/tirón', detail: `Haces ${n1(ratio, 1)} veces más series de empuje que de tirón. Añade remos o dominadas para proteger los hombros.` });
                else if (ratio < 0.67) findings.push({ level: 'info', title: 'Predominio de tirón', detail: `Haces más series de tirón que de empuje (ratio ${n1(ratio, 2)}).` });
                else findings.push({ level: 'positive', title: 'Empuje y tirón equilibrados', detail: `Ratio empuje/tirón de ${n1(ratio, 2)}.` });
            }
            if (allSets > 0 && pattern.legs / allSets < 0.2) {
                findings.push({ level: 'warning', title: 'Poco trabajo de pierna', detail: `Las piernas suponen solo el ${Math.round((pattern.legs / allSets) * 100)} % de tus series.` });
            }
        }

        let positives = 0;
        for (const p of progressions.slice(0, 8)) {
            if (p.sessions < 3) continue;
            if (p.changePct >= 2.5) {
                if (positives++ >= 3) continue;
                findings.push({ level: 'positive', title: `Progresas en ${p.name}`, detail: `1RM estimado de ${n1(p.from)} a ${n1(p.to)} kg (+${n1(p.changePct, 1)} %).` });
            } else if (p.changePct <= -5) {
                findings.push({ level: 'warning', title: `Retroceso en ${p.name}`, detail: `1RM estimado de ${n1(p.from)} a ${n1(p.to)} kg (${n1(p.changePct, 1)} %). Revisa descanso, sueño y alimentación.` });
            } else if (p.spanDays >= 21 && Math.abs(p.changePct) < 1) {
                findings.push({ level: 'info', title: `Estancamiento en ${p.name}`, detail: `Sin cambios en ${p.spanDays} días. Prueba a variar repeticiones o aplicar una descarga.` });
            }
        }

        if (avgRpe != null) {
            if (avgRpe >= 9) findings.push({ level: 'warning', title: 'Esfuerzo muy alto de forma sostenida', detail: `RPE medio de ${n1(avgRpe, 1)}. Programa semanas de descarga para evitar sobreentrenamiento.` });
            else if (avgRpe <= 5) findings.push({ level: 'info', title: 'Esfuerzo bajo', detail: `RPE medio de ${n1(avgRpe, 1)}. Acercarte a RPE 7–8 en las series efectivas mejora los resultados.` });
        }

        if (aerobicPerWeek < 150) {
            findings.push({
                level: 'info',
                title: 'Actividad aeróbica',
                detail: `${Math.round(aerobicPerWeek)} min/semana de cardio o deporte. La OMS recomienda al menos 150 min/semana de actividad moderada.`
            });
        } else {
            findings.push({ level: 'positive', title: 'Actividad aeróbica suficiente', detail: `${Math.round(aerobicPerWeek)} min/semana de cardio o deporte.` });
        }
    }
    if (daysSinceLast != null && daysSinceLast > 7) {
        findings.push({ level: 'warning', title: 'Llevas tiempo sin entrenar', detail: `Tu último entrenamiento fue hace ${daysSinceLast} días.` });
    }

    return {
        period: { start, end: today, days },
        sessions: workouts.length,
        sessionsPerWeek,
        activeWeeks,
        weeks,
        weeklySets,
        pattern,
        tonnage: Math.round(tonnage),
        avgRpe,
        aerobicPerWeek,
        daysSinceLast,
        streak: weekStreak(allWorkouts.filter((w) => w.date <= today), today),
        progressions,
        firstDate: sortedDates[0] ?? null,
        findings
    };
}

/** Días con entrenamiento en un rango, útil para el calendario. */
export function workoutDays(workouts, start, end) {
    const set = new Set(workouts.map((w) => w.date));
    return dateRange(start, end).filter((d) => set.has(d));
}
