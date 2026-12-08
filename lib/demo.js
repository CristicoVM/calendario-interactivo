// Genera datos de ejemplo realistas (5 semanas) para explorar la aplicación.
import { addDays, fromISODate, todayISO } from './dates.js';
import { FOODS } from './foods-db.js';
import { initialState, newId } from './state.js';
import { EXERCISES, estimateWorkoutKcal } from './training.js';

function rng(seed) {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 2 ** 32;
    };
}

const food = (id) => FOODS.find((f) => f.id === id);

const MEALS = {
    breakfast: [
        [['avena', 50], ['leche-semi', 250], ['platano', 120]],
        [['pan-integral', 80], ['aceite-oliva', 10], ['tomate', 60], ['jamon-serrano', 30], ['cafe-leche', 200]],
        [['skyr', 150], ['arandanos', 75], ['nueces', 15], ['cafe-solo', 60]],
        [['tortilla-francesa', 110], ['pan-integral', 40], ['zumo-naranja', 200]]
    ],
    lunch: [
        [['arroz-blanco', 180], ['pollo-pechuga', 150], ['ensalada-mixta', 150], ['aceite-oliva', 10]],
        [['lentejas-chorizo', 350], ['pan-blanco', 40], ['manzana', 180]],
        [['pasta', 200], ['carne-picada', 100], ['salsa-tomate', 60], ['queso-curado', 10]],
        [['quinoa', 150], ['salmon', 140], ['brocoli', 150], ['aceite-oliva', 8]],
        [['arroz-pollo', 350], ['ensalada-mixta', 120], ['yogur-natural', 125]]
    ],
    dinner: [
        [['merluza', 160], ['patata-cocida', 200], ['judias-verdes', 150], ['aceite-oliva', 10]],
        [['tortilla-patatas', 180], ['ensalada-mixta', 150]],
        [['pizza', 250], ['refresco-zero', 330]],
        [['ternera-magra', 150], ['boniato', 150], ['verduras-salteadas', 200]],
        [['sopa-pollo', 300], ['huevo', 100], ['pan-integral', 40]]
    ],
    snack: [
        [['yogur-griego', 125], ['almendras', 20]],
        [['whey', 30], ['leche-desnatada', 250]],
        [['manzana', 180], ['crema-cacahuete', 16]],
        [['chocolate-negro', 20], ['cafe-leche', 200]]
    ]
};

const ex = (id) => {
    const e = EXERCISES.find((x) => x.id === id);
    return { exerciseId: e.id, name: e.name, muscle: e.muscle };
};

const ROUTINES = [
    { title: 'Torso A', items: [['press-banca', 60, 8], ['remo-barra', 50, 10], ['press-militar', 35, 8], ['jalon-pecho', 45, 10], ['curl-mancuernas', 12, 12], ['extension-triceps-polea', 20, 12]] },
    { title: 'Pierna', items: [['sentadilla', 80, 6], ['peso-muerto-rumano', 70, 8], ['prensa', 140, 10], ['curl-femoral', 35, 12], ['gemelos-pie', 60, 15], ['plancha', 0, 45]] },
    { title: 'Torso B', items: [['press-inclinado-mancuernas', 22, 10], ['dominadas', 0, 8], ['elevaciones-laterales', 8, 15], ['remo-polea', 50, 12], ['fondos', 0, 10], ['face-pull', 20, 15]] }
];

export function generateDemoState(today = todayISO()) {
    const rand = rng(42);
    let state = initialState();
    state.profile = {
        name: 'Demo',
        sex: 'male',
        birthDate: '1992-04-15',
        heightCm: 178,
        activity: 'moderate',
        goal: 'lose',
        rateKgPerWeek: 0.5,
        createdAt: new Date(fromISODate(addDays(today, -35))).toISOString()
    };
    const days = 35;
    let weight = 84.2;
    let routineIdx = 0;
    let sessionCount = 0;
    for (let i = days - 1; i >= 0; i--) {
        const date = addDays(today, -i);
        const dow = (fromISODate(date).getDay() + 6) % 7; // 0 = lunes
        weight -= 0.5 / 7 + (rand() - 0.5) * 0.05;
        if (rand() < 0.75 || i === 0) state.weights.push({ date, kg: Math.round((weight + (rand() - 0.5) * 0.6) * 10) / 10 });

        // Comidas (algún día sin registrar para que sea realista)
        if (i !== 0 && rand() < 0.1) continue;
        let order = 0;
        for (const type of ['breakfast', 'lunch', 'dinner', 'snack']) {
            if (i === 0 && type !== 'breakfast' && type !== 'lunch') continue; // hoy: solo hasta mediodía
            if (type === 'snack' && rand() < 0.15) continue;
            const options = MEALS[type];
            const combo = options[Math.floor(rand() * options.length)];
            for (const [fid, grams] of combo) {
                const f = food(fid);
                const g = Math.round(grams * (1.05 + rand() * 0.35));
                state.meals.push({
                    id: newId(),
                    date,
                    mealType: type,
                    name: f.name,
                    grams: g,
                    per100: { ...f.per100 },
                    source: 'db',
                    foodId: f.id,
                    createdAt: new Date(fromISODate(date).getTime() + order++ * 60000).toISOString()
                });
            }
        }
        state.water[date] = 250 * Math.round(6 + rand() * 4);

        // Entrenamientos: lunes, miércoles y viernes fuerza; sábado carrera; martes caminata a veces
        if ((dow === 0 || dow === 2 || dow === 4) && i !== 0) {
            const r = ROUTINES[routineIdx % ROUTINES.length];
            const progression = Math.floor(sessionCount / 3) * 2.5;
            routineIdx++;
            sessionCount++;
            const exercises = r.items.map(([id, kg, reps]) => {
                const load = kg > 0 ? kg + progression * (kg >= 50 ? 1 : 0.4) : 0;
                return {
                    ...ex(id),
                    sets: Array.from({ length: 3 }, (_, k) => ({
                        reps: Math.max(1, reps - (k === 2 && rand() < 0.4 ? 1 : 0)),
                        weightKg: Math.round(load * 2) / 2,
                        done: true
                    }))
                };
            });
            const w = { id: newId(), date, type: 'strength', title: r.title, durationMin: 60 + Math.round(rand() * 15), rpe: 7 + Math.round(rand()), notes: '', exercises };
            w.kcal = estimateWorkoutKcal(w, weight);
            w.createdAt = new Date(fromISODate(date)).toISOString();
            state.workouts.push(w);
        } else if (dow === 5 && i !== 0) {
            const km = Math.round((5 + rand() * 3) * 10) / 10;
            const w = { id: newId(), date, type: 'cardio', title: 'Carrera', activityId: 'correr', durationMin: Math.round(km * (5.8 + rand() * 0.6)), distanceKm: km, rpe: 6, notes: '' };
            w.kcal = estimateWorkoutKcal(w, weight);
            w.createdAt = new Date(fromISODate(date)).toISOString();
            state.workouts.push(w);
        } else if (dow === 1 && rand() < 0.6 && i !== 0) {
            const w = { id: newId(), date, type: 'cardio', title: 'Paseo', activityId: 'caminar-rapido', durationMin: 45, distanceKm: 4.5, rpe: 3, notes: '' };
            w.kcal = estimateWorkoutKcal(w, weight);
            w.createdAt = new Date(fromISODate(date)).toISOString();
            state.workouts.push(w);
        }
    }
    return state;
}
