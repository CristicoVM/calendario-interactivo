// Modelo de datos y transformaciones puras del estado de la aplicación.
// lib/store.js añade la persistencia (localStorage) y la suscripción de React.

import { calcTargets, mergeTargets, NUTRIENT_KEYS, validatePer100 } from './nutrition.js';
import { ageFromBirthDate, isValidISODate, todayISO } from './dates.js';

export const SCHEMA_VERSION = 1;

export function initialState() {
    return {
        version: SCHEMA_VERSION,
        profile: null,
        settings: { customTargets: null, addExerciseCalories: false },
        meals: [],
        customFoods: [],
        workouts: [],
        weights: [],
        water: {},
        analyses: [],
        clock: {}
    };
}

export function newId() {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

const num = (v) => (v === '' || v == null ? NaN : Number(v));
const round1 = (v) => Math.round(v * 10) / 10;

function cleanPer100(per100) {
    const out = {};
    for (const k of NUTRIENT_KEYS) {
        const v = num(per100?.[k]);
        out[k] = Number.isFinite(v) && v >= 0 ? round1(v) : 0;
    }
    return out;
}

// ——— Validación ———

export function validateProfile(p) {
    const errors = {};
    if (!['male', 'female'].includes(p.sex)) errors.sex = 'Selecciona una opción.';
    const age = ageFromBirthDate(p.birthDate);
    if (age == null) errors.birthDate = 'Introduce una fecha válida.';
    else if (age < 16 || age > 100) errors.birthDate = 'La aplicación está pensada para personas de 16 a 100 años.';
    const h = num(p.heightCm);
    if (!(h >= 120 && h <= 230)) errors.heightCm = 'Introduce una altura entre 120 y 230 cm.';
    if (p.weightKg !== undefined) {
        const w = num(p.weightKg);
        if (!(w >= 30 && w <= 300)) errors.weightKg = 'Introduce un peso entre 30 y 300 kg.';
    }
    if (!p.activity) errors.activity = 'Selecciona tu nivel de actividad.';
    if (!p.goal) errors.goal = 'Selecciona un objetivo.';
    return errors;
}

export function validateMeal(m) {
    const errors = [];
    if (!isValidISODate(m.date)) errors.push('Fecha no válida.');
    if (!m.name || !String(m.name).trim()) errors.push('El alimento necesita un nombre.');
    const g = num(m.grams);
    if (!(g > 0 && g <= 5000)) errors.push('La cantidad debe estar entre 1 y 5000 g.');
    errors.push(...validatePer100(m.per100 ?? {}));
    return errors;
}

export function validateWorkout(w) {
    const errors = [];
    if (!isValidISODate(w.date)) errors.push('Fecha no válida.');
    if (!['strength', 'cardio', 'sport', 'mobility'].includes(w.type)) errors.push('Tipo de entrenamiento no válido.');
    const d = num(w.durationMin);
    if (!(d > 0 && d <= 600)) errors.push('La duración debe estar entre 1 y 600 minutos.');
    if (w.rpe != null && w.rpe !== '' && !(num(w.rpe) >= 1 && num(w.rpe) <= 10)) errors.push('El esfuerzo (RPE) debe estar entre 1 y 10.');
    if (w.type === 'strength') {
        const exs = w.exercises ?? [];
        if (!exs.length) errors.push('Añade al menos un ejercicio.');
        for (const ex of exs) {
            if (!ex.name) errors.push('Hay un ejercicio sin nombre.');
            if (!(ex.sets ?? []).length) errors.push(`${ex.name || 'Un ejercicio'} no tiene series.`);
            for (const s of ex.sets ?? []) {
                if (!(num(s.reps) > 0 && num(s.reps) <= 1000)) {
                    errors.push(`Revisa las repeticiones de ${ex.name}.`);
                    break;
                }
                if (s.weightKg !== '' && s.weightKg != null && !(num(s.weightKg) >= 0 && num(s.weightKg) <= 1000)) {
                    errors.push(`Revisa el peso de ${ex.name}.`);
                    break;
                }
            }
        }
    } else if (!w.activityId) {
        errors.push('Selecciona la actividad.');
    }
    if (w.distanceKm != null && w.distanceKm !== '' && !(num(w.distanceKm) >= 0 && num(w.distanceKm) <= 500)) errors.push('Distancia no válida.');
    return [...new Set(errors)];
}

// ——— Selectores ———

/** Peso vigente en una fecha: el último registro en o antes de la fecha; si no hay, el primero. */
export function weightOn(state, date = todayISO()) {
    const sorted = [...state.weights].sort((a, b) => a.date.localeCompare(b.date));
    if (!sorted.length) return null;
    let found = null;
    for (const w of sorted) if (w.date <= date) found = w;
    return (found ?? sorted[0]).kg;
}

export function targetsOn(state, date = todayISO()) {
    const p = state.profile;
    if (!p) return null;
    const weightKg = weightOn(state, date);
    if (!weightKg) return null;
    const calc = calcTargets({ ...p, weightKg, age: ageFromBirthDate(p.birthDate, date) });
    return mergeTargets(calc, state.settings?.customTargets);
}

export function mealsOn(state, date) {
    return state.meals.filter((m) => m.date === date).sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''));
}

export function workoutsOn(state, date) {
    return state.workouts.filter((w) => w.date === date);
}

/** Alimentos usados recientemente (únicos por nombre), del más reciente al más antiguo. */
export function recentFoods(state, limit = 12) {
    const seen = new Set();
    const out = [];
    const sorted = [...state.meals].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
    for (const m of sorted) {
        const key = m.name.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ name: m.name, per100: m.per100, grams: m.grams, foodId: m.foodId ?? null, source: m.source });
        if (out.length >= limit) break;
    }
    return out;
}

// ——— Transformaciones (devuelven un estado nuevo) ———

export function setProfile(state, profile, weightKg) {
    const p = {
        name: String(profile.name ?? '').trim().slice(0, 40),
        sex: profile.sex,
        birthDate: profile.birthDate,
        heightCm: num(profile.heightCm),
        activity: profile.activity,
        goal: profile.goal,
        rateKgPerWeek: profile.goal === 'maintain' ? 0 : num(profile.rateKgPerWeek) || 0.5,
        createdAt: state.profile?.createdAt ?? new Date().toISOString()
    };
    let next = { ...state, profile: p };
    if (weightKg != null && Number.isFinite(num(weightKg))) next = setWeight(next, todayISO(), weightKg);
    return next;
}

export function addMeal(state, meal) {
    const errors = validateMeal(meal);
    if (errors.length) throw new ValidationError(errors);
    const entry = {
        id: meal.id ?? newId(),
        date: meal.date,
        mealType: meal.mealType ?? 'snack',
        name: String(meal.name).trim().slice(0, 80),
        grams: round1(num(meal.grams)),
        per100: cleanPer100(meal.per100),
        source: meal.source ?? 'manual',
        foodId: meal.foodId ?? null,
        createdAt: meal.createdAt ?? new Date().toISOString()
    };
    return { ...state, meals: [...state.meals, entry] };
}

export function addMeals(state, meals) {
    return meals.reduce((s, m) => addMeal(s, m), state);
}

export function updateMeal(state, id, patch) {
    const current = state.meals.find((m) => m.id === id);
    if (!current) return state;
    const merged = { ...current, ...patch };
    const errors = validateMeal(merged);
    if (errors.length) throw new ValidationError(errors);
    merged.grams = round1(num(merged.grams));
    merged.per100 = cleanPer100(merged.per100);
    return { ...state, meals: state.meals.map((m) => (m.id === id ? merged : m)) };
}

export function deleteMeal(state, id) {
    return { ...state, meals: state.meals.filter((m) => m.id !== id) };
}

export function copyMealsToDate(state, fromDate, toDate, mealType) {
    const src = state.meals.filter((m) => m.date === fromDate && (!mealType || m.mealType === mealType));
    const now = Date.now();
    const copies = src.map((m, i) => ({ ...m, id: newId(), date: toDate, createdAt: new Date(now + i).toISOString() }));
    return { ...state, meals: [...state.meals, ...copies] };
}

export function saveCustomFood(state, food) {
    const errors = [];
    if (!food.name?.trim()) errors.push('El alimento necesita un nombre.');
    errors.push(...validatePer100(food.per100 ?? {}));
    const sg = num(food.serving?.grams);
    if (food.serving?.grams != null && food.serving.grams !== '' && !(sg > 0 && sg <= 5000)) errors.push('La porción debe estar entre 1 y 5000 g.');
    if (errors.length) throw new ValidationError(errors);
    const barcode = food.barcode ? String(food.barcode).replace(/\D/g, '').slice(0, 14) : null;
    const entry = {
        id: food.id ?? (barcode ? `barcode-${barcode}` : `custom-${newId()}`),
        name: food.name.trim().slice(0, 80),
        category: barcode ? 'Escaneados' : 'Mis alimentos',
        per100: cleanPer100(food.per100),
        serving: sg > 0 ? { name: food.serving?.name?.trim() || 'porción', grams: sg } : { name: '100 g', grams: 100 },
        aliases: [food.brand, barcode].filter(Boolean).join(' '),
        custom: true
    };
    if (barcode) {
        entry.barcode = barcode;
        if (food.brand) entry.brand = String(food.brand).trim().slice(0, 60);
        if (food.source) entry.source = food.source;
    }
    const exists = state.customFoods.some((f) => f.id === entry.id);
    return {
        ...state,
        customFoods: exists ? state.customFoods.map((f) => (f.id === entry.id ? entry : f)) : [...state.customFoods, entry]
    };
}

/** Alimento guardado con un código de barras concreto, si existe. */
export function foodByBarcode(state, barcode) {
    return state.customFoods.find((f) => f.barcode === barcode) ?? null;
}

export function deleteCustomFood(state, id) {
    return { ...state, customFoods: state.customFoods.filter((f) => f.id !== id) };
}

function cleanWorkout(w, kcal) {
    const base = {
        id: w.id ?? newId(),
        date: w.date,
        type: w.type,
        title: String(w.title ?? '').trim().slice(0, 60),
        durationMin: Math.round(num(w.durationMin)),
        rpe: w.rpe === '' || w.rpe == null ? null : Math.round(num(w.rpe)),
        notes: String(w.notes ?? '').trim().slice(0, 500),
        kcal: Math.round(kcal ?? 0),
        createdAt: w.createdAt ?? new Date().toISOString()
    };
    if (w.type === 'strength') {
        base.exercises = (w.exercises ?? []).map((ex) => ({
            exerciseId: ex.exerciseId ?? null,
            name: String(ex.name).trim(),
            muscle: ex.muscle ?? 'core',
            sets: (ex.sets ?? []).map((s) => ({
                reps: Math.round(num(s.reps)),
                weightKg: s.weightKg === '' || s.weightKg == null ? 0 : round1(num(s.weightKg)),
                done: s.done !== false
            }))
        }));
    } else {
        base.activityId = w.activityId;
        base.distanceKm = w.distanceKm === '' || w.distanceKm == null ? null : round1(num(w.distanceKm));
        // MET calculado (p. ej. sesión de cinta con velocidad e inclinación conocidas)
        if (num(w.met) > 0 && num(w.met) < 25) base.met = round1(num(w.met));
        if (num(w.steps) > 0) base.steps = Math.round(num(w.steps));
    }
    return base;
}

export function saveWorkout(state, workout, kcal) {
    const errors = validateWorkout(workout);
    if (errors.length) throw new ValidationError(errors);
    const entry = cleanWorkout(workout, kcal);
    const exists = state.workouts.some((w) => w.id === entry.id);
    return {
        ...state,
        workouts: exists ? state.workouts.map((w) => (w.id === entry.id ? entry : w)) : [...state.workouts, entry]
    };
}

export function deleteWorkout(state, id) {
    return { ...state, workouts: state.workouts.filter((w) => w.id !== id) };
}

export function setWeight(state, date, kg) {
    const v = num(kg);
    if (!isValidISODate(date)) throw new ValidationError(['Fecha no válida.']);
    if (!(v >= 30 && v <= 300)) throw new ValidationError(['Introduce un peso entre 30 y 300 kg.']);
    const others = state.weights.filter((w) => w.date !== date);
    return { ...state, weights: [...others, { date, kg: round1(v) }].sort((a, b) => a.date.localeCompare(b.date)) };
}

export function deleteWeight(state, date) {
    return { ...state, weights: state.weights.filter((w) => w.date !== date) };
}

export function setWater(state, date, ml) {
    const v = Math.max(0, Math.min(10000, Math.round(num(ml) || 0)));
    const water = { ...state.water };
    if (v === 0) delete water[date];
    else water[date] = v;
    return { ...state, water };
}

export function updateSettings(state, patch) {
    return { ...state, settings: { ...state.settings, ...patch } };
}

export function saveAnalysis(state, analysis) {
    const entry = { id: newId(), createdAt: new Date().toISOString(), ...analysis };
    return { ...state, analyses: [entry, ...state.analyses].slice(0, 20) };
}

// ——— Importación / migración ———

export class ValidationError extends Error {
    constructor(errors) {
        super(errors.join(' '));
        this.errors = errors;
        this.name = 'ValidationError';
    }
}

/** Normaliza datos cargados (de localStorage o de una copia de seguridad). Lanza si no son válidos. */
export function migrate(raw) {
    if (!raw || typeof raw !== 'object') throw new ValidationError(['El archivo no contiene datos válidos.']);
    if (raw.version > SCHEMA_VERSION) throw new ValidationError(['Los datos son de una versión más reciente de la aplicación.']);
    const base = initialState();
    const arr = (v) => (Array.isArray(v) ? v : []);
    const state = {
        ...base,
        profile: raw.profile && typeof raw.profile === 'object' ? raw.profile : null,
        settings: { ...base.settings, ...(raw.settings && typeof raw.settings === 'object' ? raw.settings : {}) },
        meals: arr(raw.meals).filter((m) => m && isValidISODate(m.date) && m.name && m.per100 && Number(m.grams) > 0),
        customFoods: arr(raw.customFoods).filter((f) => f && f.id && f.name && f.per100),
        workouts: arr(raw.workouts).filter((w) => w && isValidISODate(w.date) && w.type),
        weights: arr(raw.weights).filter((w) => w && isValidISODate(w.date) && Number(w.kg) > 0),
        water: raw.water && typeof raw.water === 'object' && !Array.isArray(raw.water) ? raw.water : {},
        analyses: arr(raw.analyses),
        clock: raw.clock && typeof raw.clock === 'object' && !Array.isArray(raw.clock) ? raw.clock : {}
    };
    state.version = SCHEMA_VERSION;
    return state;
}
