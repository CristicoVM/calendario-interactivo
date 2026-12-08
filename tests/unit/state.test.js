import { describe, expect, it } from 'vitest';
import * as S from '../../lib/state.js';
import { todayISO, addDays, monthGrid, startOfWeek, ageFromBirthDate, isValidISODate } from '../../lib/dates.js';

const profile = { name: 'Ana', sex: 'female', birthDate: '1995-05-10', heightCm: 165, activity: 'moderate', goal: 'lose', rateKgPerWeek: 0.5 };
const rice = { kcal: 130, protein: 2.7, carbs: 28.2, fat: 0.3, fiber: 0.4 };

describe('perfil y peso', () => {
    it('valida el perfil', () => {
        expect(S.validateProfile({ ...profile, weightKg: 60 })).toEqual({});
        const e = S.validateProfile({ ...profile, heightCm: 50, weightKg: 10, birthDate: '2020-01-01' });
        expect(Object.keys(e).sort()).toEqual(['birthDate', 'heightCm', 'weightKg']);
    });
    it('crea perfil con peso inicial y calcula objetivos', () => {
        const s = S.setProfile(S.initialState(), profile, 60);
        expect(s.weights).toEqual([{ date: todayISO(), kg: 60 }]);
        const t = S.targetsOn(s);
        expect(t.calories).toBeGreaterThan(1200);
        expect(t.proteinG).toBe(120);
    });
    it('peso vigente por fecha', () => {
        let s = S.initialState();
        s = S.setWeight(s, '2026-01-01', 80);
        s = S.setWeight(s, '2026-01-10', 79);
        s = S.setWeight(s, '2026-01-10', 78.5); // sustituye el mismo día
        expect(s.weights).toHaveLength(2);
        expect(S.weightOn(s, '2025-12-01')).toBe(80);
        expect(S.weightOn(s, '2026-01-05')).toBe(80);
        expect(S.weightOn(s, '2026-02-01')).toBe(78.5);
        expect(() => S.setWeight(s, '2026-01-01', 5)).toThrow(S.ValidationError);
    });
});

describe('comidas', () => {
    it('añade, edita y elimina', () => {
        let s = S.addMeal(S.initialState(), { date: '2026-01-01', mealType: 'lunch', name: 'Arroz', grams: 150, per100: rice });
        expect(s.meals).toHaveLength(1);
        const id = s.meals[0].id;
        s = S.updateMeal(s, id, { grams: 200 });
        expect(s.meals[0].grams).toBe(200);
        expect(S.mealsOn(s, '2026-01-01')).toHaveLength(1);
        s = S.deleteMeal(s, id);
        expect(s.meals).toHaveLength(0);
    });
    it('rechaza entradas inválidas', () => {
        expect(() => S.addMeal(S.initialState(), { date: '2026-01-01', name: '', grams: 0, per100: rice })).toThrow(S.ValidationError);
        expect(() => S.addMeal(S.initialState(), { date: 'ayer', name: 'x', grams: 10, per100: rice })).toThrow();
        expect(() => S.addMeal(S.initialState(), { date: '2026-01-01', name: 'x', grams: 10, per100: { kcal: 1, protein: 90, carbs: 90, fat: 0 } })).toThrow();
    });
    it('copia comidas a otro día', () => {
        let s = S.addMeal(S.initialState(), { date: '2026-01-01', mealType: 'breakfast', name: 'Avena', grams: 40, per100: rice });
        s = S.addMeal(s, { date: '2026-01-01', mealType: 'lunch', name: 'Arroz', grams: 150, per100: rice });
        s = S.copyMealsToDate(s, '2026-01-01', '2026-01-02', 'breakfast');
        expect(S.mealsOn(s, '2026-01-02').map((m) => m.name)).toEqual(['Avena']);
        expect(new Set(s.meals.map((m) => m.id)).size).toBe(3);
    });
    it('alimentos recientes únicos', () => {
        let s = S.initialState();
        for (const n of ['A', 'B', 'A']) s = S.addMeal(s, { date: '2026-01-01', name: n, grams: 10, per100: rice, createdAt: new Date(Date.now() + s.meals.length).toISOString() });
        expect(S.recentFoods(s).map((r) => r.name)).toEqual(['A', 'B']);
    });
    it('alimentos personalizados', () => {
        let s = S.saveCustomFood(S.initialState(), { name: 'Mi batido', per100: { kcal: 80, protein: 8, carbs: 8, fat: 1.5, fiber: 0 }, serving: { name: 'vaso', grams: 300 } });
        expect(s.customFoods[0].serving.grams).toBe(300);
        expect(() => S.saveCustomFood(s, { name: '', per100: {} })).toThrow();
        s = S.deleteCustomFood(s, s.customFoods[0].id);
        expect(s.customFoods).toHaveLength(0);
    });
});

describe('entrenamientos', () => {
    const w = { date: '2026-01-01', type: 'strength', durationMin: 45, rpe: 8, exercises: [{ exerciseId: 'sentadilla', name: 'Sentadilla', muscle: 'quads', sets: [{ reps: '5', weightKg: '100' }] }] };
    it('guarda con tipos numéricos y permite editar', () => {
        let s = S.saveWorkout(S.initialState(), w, 300);
        expect(s.workouts[0].exercises[0].sets[0]).toEqual({ reps: 5, weightKg: 100, done: true });
        expect(s.workouts[0].kcal).toBe(300);
        s = S.saveWorkout(s, { ...s.workouts[0], durationMin: 50 }, 330);
        expect(s.workouts).toHaveLength(1);
        expect(s.workouts[0].durationMin).toBe(50);
    });
    it('valida', () => {
        expect(S.validateWorkout({ ...w, exercises: [] })).toContain('Añade al menos un ejercicio.');
        expect(S.validateWorkout({ ...w, durationMin: 0 }).length).toBeGreaterThan(0);
        expect(S.validateWorkout({ date: '2026-01-01', type: 'cardio', durationMin: 30 })).toContain('Selecciona la actividad.');
        expect(S.validateWorkout({ date: '2026-01-01', type: 'cardio', durationMin: 30, activityId: 'correr', distanceKm: 5 })).toEqual([]);
    });
});

describe('agua, ajustes y migración', () => {
    it('agua acotada', () => {
        let s = S.setWater(S.initialState(), '2026-01-01', 750);
        expect(s.water['2026-01-01']).toBe(750);
        s = S.setWater(s, '2026-01-01', -5);
        expect(s.water['2026-01-01']).toBeUndefined();
    });
    it('migración filtra registros corruptos', () => {
        const m = S.migrate({ version: 1, meals: [{ date: 'x' }, { date: '2026-01-01', name: 'ok', grams: 1, per100: rice }], weights: 'no', water: [] });
        expect(m.meals).toHaveLength(1);
        expect(m.weights).toEqual([]);
        expect(m.water).toEqual({});
        expect(() => S.migrate(null)).toThrow();
        expect(() => S.migrate({ version: 99 })).toThrow();
    });
});

describe('fechas', () => {
    it('cuadrícula mensual empieza en lunes', () => {
        const g = monthGrid(2026, 11); // diciembre 2026, empieza en martes
        expect(g[0][0]).toBeNull();
        expect(g[0][1]).toBe('2026-12-01');
        expect(g.flat().filter(Boolean)).toHaveLength(31);
    });
    it('utilidades', () => {
        expect(startOfWeek('2026-12-08')).toBe('2026-12-07');
        expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
        expect(ageFromBirthDate('2000-12-09', '2026-12-08')).toBe(25);
        expect(isValidISODate('2026-02-30')).toBe(false);
    });
});

import { generateDemoState } from '../../lib/demo.js';
import { validateMeal, validateWorkout } from '../../lib/state.js';
describe('datos de ejemplo', () => {
    it('son válidos según las mismas reglas que la interfaz', () => {
        const s = generateDemoState('2026-12-08');
        expect(s.meals.length).toBeGreaterThan(80);
        expect(s.workouts.length).toBeGreaterThan(10);
        for (const m of s.meals) expect(validateMeal(m)).toEqual([]);
        for (const w of s.workouts) expect(validateWorkout(w)).toEqual([]);
        expect(S.migrate(JSON.parse(JSON.stringify(s))).meals.length).toBe(s.meals.length);
        expect(S.targetsOn(s, '2026-12-08').calories).toBeGreaterThan(1500);
    });
});
