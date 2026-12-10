// Cardio: sesiones en cinta (velocidad e inclinación) y contador de pasos.
//
// Gasto con las ecuaciones metabólicas del ACSM (Guidelines for Exercise Testing
// and Prescription): VO2 en ml/kg/min con S = velocidad en m/min y G = pendiente.
//   caminar: 3,5 + 0,1·S + 1,8·S·G      correr: 3,5 + 0,2·S + 0,9·S·G
// kcal/min ≈ VO2 · kg / 1000 · 5.

export const LEVELS = [
    { id: 'beginner', label: 'Principiante' },
    { id: 'intermediate', label: 'Intermedio' },
    { id: 'advanced', label: 'Avanzado' }
];

const RUN_FROM_KMH = 7.5;

export function vo2(speedKmh, inclinePct) {
    const S = (speedKmh * 1000) / 60;
    const G = inclinePct / 100;
    return speedKmh >= RUN_FROM_KMH ? 3.5 + 0.2 * S + 0.9 * S * G : 3.5 + 0.1 * S + 1.8 * S * G;
}

export const metOf = (speedKmh, inclinePct) => vo2(speedKmh, inclinePct) / 3.5;

// Plantillas por nivel: [minutos, km/h, % inclinación, nombre del tramo]
const PLANS = {
    incline: {
        title: 'Caminata en pendiente',
        why: 'Quema muchas calorías con poco impacto en las rodillas. Ideal para perder grasa y para empezar.',
        levels: {
            beginner: [[5, 4.5, 1, 'Calentamiento'], [20, 5.0, 6, 'Caminata en subida'], [5, 4.0, 0, 'Vuelta a la calma']],
            intermediate: [[5, 5.0, 2, 'Calentamiento'], [25, 5.5, 9, 'Caminata en subida'], [5, 4.5, 0, 'Vuelta a la calma']],
            advanced: [[5, 5.0, 3, 'Calentamiento'], [30, 6.0, 12, 'Caminata en subida'], [5, 4.5, 0, 'Vuelta a la calma']]
        }
    },
    intervals: {
        title: 'Intervalos',
        why: 'Alterna tramos rápidos y suaves: mejora la resistencia en menos tiempo.',
        levels: {
            beginner: [[5, 4.5, 1, 'Calentamiento'], ...repeat(5, [[1, 6.5, 1, 'Rápido'], [2, 4.8, 1, 'Suave']]), [5, 4.0, 0, 'Vuelta a la calma']],
            intermediate: [[5, 5.5, 1, 'Calentamiento'], ...repeat(6, [[1, 9.5, 1, 'Rápido'], [1.5, 5.5, 1, 'Suave']]), [5, 4.5, 0, 'Vuelta a la calma']],
            advanced: [[5, 6.5, 1, 'Calentamiento'], ...repeat(8, [[1, 12.0, 1, 'Rápido'], [1, 6.0, 1, 'Suave']]), [5, 5.0, 0, 'Vuelta a la calma']]
        }
    },
    steady: {
        title: 'Ritmo constante',
        why: 'Una sesión cómoda a ritmo continuo: buena para la salud del corazón y para días de recuperación.',
        levels: {
            beginner: [[5, 4.5, 1, 'Calentamiento'], [25, 5.5, 2, 'Paso ligero'], [5, 4.0, 0, 'Vuelta a la calma']],
            intermediate: [[5, 5.5, 1, 'Calentamiento'], [25, 8.0, 1, 'Trote suave'], [5, 4.5, 0, 'Vuelta a la calma']],
            advanced: [[5, 6.5, 1, 'Calentamiento'], [30, 10.0, 1, 'Carrera continua'], [5, 5.0, 0, 'Vuelta a la calma']]
        }
    }
};

function repeat(n, block) {
    return Array.from({ length: n }, (_, i) => block.map(([m, s, g, name]) => [m, s, g, `${name} ${i + 1}/${n}`])).flat();
}

/** Orden recomendado de las sesiones según el objetivo. */
const ORDER = { lose: ['incline', 'intervals', 'steady'], gain: ['steady', 'incline', 'intervals'], maintain: ['intervals', 'incline', 'steady'] };

/** Sesiones de cinta para el nivel y objetivo, con kcal estimadas. */
export function treadmillSessions({ level = 'beginner', goal = 'maintain', weightKg = 70 } = {}) {
    return (ORDER[goal] ?? ORDER.maintain).map((id) => {
        const plan = PLANS[id];
        const segments = plan.levels[level].map(([minutes, speedKmh, inclinePct, name]) => ({ minutes, speedKmh, inclinePct, name }));
        const minutes = segments.reduce((a, s) => a + s.minutes, 0);
        const kcal = segments.reduce((a, s) => a + ((vo2(s.speedKmh, s.inclinePct) * weightKg) / 1000) * 5 * s.minutes, 0);
        const distanceKm = segments.reduce((a, s) => a + (s.speedKmh * s.minutes) / 60, 0);
        const met = segments.reduce((a, s) => a + metOf(s.speedKmh, s.inclinePct) * s.minutes, 0) / minutes;
        return { id, title: plan.title, why: plan.why, segments, minutes, kcal: Math.round(kcal), distanceKm: Math.round(distanceKm * 10) / 10, met: Math.round(met * 10) / 10 };
    });
}

/** Plantilla de entrenamiento para registrar una sesión de cinta. */
export function sessionToWorkout(session) {
    return {
        type: 'cardio',
        activityId: 'cinta',
        title: `Cinta: ${session.title}`,
        durationMin: Math.round(session.minutes),
        distanceKm: session.distanceKm,
        met: session.met,
        rpe: session.id === 'intervals' ? 8 : 6,
        notes: session.segments.map((s) => `${s.minutes}' ${s.name}: ${s.speedKmh} km/h, ${s.inclinePct} %`).join(' · ').slice(0, 500)
    };
}

// ——— Pasos ———

/** Longitud de zancada caminando ≈ 0,415 × altura. */
export const strideM = (heightCm) => ((Number(heightCm) || 170) * 0.415) / 100;

/** kcal activas de caminar: ~0,5 kcal por kg y km a paso normal. */
export const walkKcal = (km, weightKg) => Math.round(km * (Number(weightKg) || 70) * 0.5);

/**
 * Detector de pasos con el acelerómetro: filtra la magnitud de la aceleración y
 * cuenta picos por encima de un umbral adaptativo, con al menos 250 ms entre pasos.
 */
export function createStepDetector({ minIntervalMs = 250 } = {}) {
    let smooth = null;
    let mean = 9.81;
    let above = false;
    let lastStep = -Infinity;
    let steps = 0;
    return {
        get steps() {
            return steps;
        },
        reset() {
            steps = 0;
        },
        /** Añade una lectura (m/s², con gravedad). Devuelve true si cuenta un paso. */
        push(x, y, z, t) {
            const mag = Math.sqrt(x * x + y * y + z * z);
            smooth = smooth == null ? mag : smooth * 0.75 + mag * 0.25;
            mean = mean * 0.98 + smooth * 0.02;
            const delta = smooth - mean;
            if (!above && delta > 1.1 && t - lastStep >= minIntervalMs) {
                above = true;
                lastStep = t;
                steps++;
                return true;
            }
            if (above && delta < 0.3) above = false;
            return false;
        }
    };
}
