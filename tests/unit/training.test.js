import { describe, expect, it } from 'vitest';
import {
    estimate1RM,
    estimateWorkoutKcal,
    runningMet,
    workoutVolume,
    exerciseHistory,
    analyzeTraining,
    weekStreak,
    EXERCISES
} from '../../lib/training.js';
import { addDays } from '../../lib/dates.js';

const strength = (date, sets, extra = {}) => ({
    id: date + Math.random(),
    date,
    type: 'strength',
    durationMin: 60,
    rpe: 7,
    exercises: sets,
    ...extra
});

describe('1RM estimado (Epley)', () => {
    it('calcula correctamente', () => {
        expect(estimate1RM(100, 1)).toBe(100);
        expect(estimate1RM(100, 10)).toBeCloseTo(133.33, 1);
        expect(estimate1RM(100, 15)).toBeNull();
        expect(estimate1RM(0, 5)).toBeNull();
    });
});

describe('gasto energético', () => {
    it('MET de carrera interpolado por velocidad', () => {
        expect(runningMet(8)).toBeCloseTo(8.3);
        expect(runningMet(10.5)).toBeGreaterThan(9.8);
        expect(runningMet(10.5)).toBeLessThan(11);
        expect(runningMet(30)).toBe(19);
    });
    it('kcal activas = (MET-1) × kg × h', () => {
        // correr 10 km en 60 min = 10 km/h → MET ≈ 10.03
        const k = estimateWorkoutKcal({ type: 'cardio', activityId: 'correr', durationMin: 60, distanceKm: 10 }, 70);
        expect(k).toBeGreaterThan(620);
        expect(k).toBeLessThan(640);
        // fuerza RPE 8 → MET 6 → 5 × 80 × 1 = 400
        expect(estimateWorkoutKcal({ type: 'strength', rpe: 8, durationMin: 60 }, 80)).toBe(400);
        expect(estimateWorkoutKcal({ type: 'strength', rpe: 8, durationMin: 0 }, 80)).toBe(0);
    });
});

describe('volumen', () => {
    it('cuenta solo series completadas', () => {
        const w = strength('2026-01-01', [
            { exerciseId: 'press-banca', name: 'Press de banca', muscle: 'chest', sets: [{ reps: 8, weightKg: 80 }, { reps: 8, weightKg: 80, done: false }] },
            { exerciseId: 'sentadilla', name: 'Sentadilla', muscle: 'quads', sets: [{ reps: 5, weightKg: 100 }] }
        ]);
        const v = workoutVolume(w);
        expect(v.sets).toBe(2);
        expect(v.tonnage).toBe(8 * 80 + 5 * 100);
        expect(v.setsByMuscle).toEqual({ chest: 1, quads: 1 });
    });
    it('cardio no suma series', () => {
        expect(workoutVolume({ type: 'cardio' }).sets).toBe(0);
    });
});

describe('historial y análisis', () => {
    const today = '2026-03-28';
    const bench = (kg) => ({ exerciseId: 'press-banca', name: 'Press de banca', muscle: 'chest', sets: [{ reps: 5, weightKg: kg }, { reps: 5, weightKg: kg }, { reps: 5, weightKg: kg }] });
    const row = () => ({ exerciseId: 'remo-barra', name: 'Remo con barra', muscle: 'back', sets: Array(3).fill({ reps: 8, weightKg: 60 }) });
    const squat = () => ({ exerciseId: 'sentadilla', name: 'Sentadilla', muscle: 'quads', sets: Array(3).fill({ reps: 5, weightKg: 100 }) });

    const workouts = [];
    for (let i = 0; i < 12; i++) {
        const date = addDays(today, -27 + i * 2 + Math.floor(i / 3));
        workouts.push(strength(date, [bench(80 + i * 1.25), row(), squat()]));
    }

    it('historial de 1RM por ejercicio', () => {
        const h = exerciseHistory(workouts);
        expect(h['press-banca'].points).toHaveLength(12);
        expect(h['press-banca'].points[11].e1rm).toBeGreaterThan(h['press-banca'].points[0].e1rm);
    });

    it('detecta progresión, frecuencia y grupos sin trabajar', () => {
        const a = analyzeTraining(workouts, today);
        expect(a.sessions).toBe(12);
        expect(a.sessionsPerWeek).toBe(3);
        expect(a.weeks).toHaveLength(4);
        const titles = a.findings.map((f) => f.title);
        expect(titles).toContain('Buena frecuencia');
        expect(titles).toContain('Progresas en Press de banca');
        expect(titles).toContain('Grupos musculares sin trabajar');
        expect(a.weeklySets.chest).toBe(9);
        expect(a.findings.find((f) => f.title === 'Grupos musculares sin trabajar').detail).toMatch(/Hombros/);
    });

    it('detecta desequilibrio empuje/tirón', () => {
        const pushOnly = workouts.map((w) => ({ ...w, exercises: [bench(80), bench(80), row()] }));
        const a = analyzeTraining(pushOnly, today);
        expect(a.findings.some((f) => f.title === 'Desequilibrio empuje/tirón')).toBe(true);
    });

    it('sin datos', () => {
        const a = analyzeTraining([], today);
        expect(a.sessions).toBe(0);
        expect(a.findings[0].title).toBe('Sin entrenamientos registrados');
    });

    it('aviso por inactividad', () => {
        const a = analyzeTraining([strength('2026-03-01', [bench(80)])], today);
        expect(a.daysSinceLast).toBe(27);
        expect(a.findings.some((f) => f.title === 'Llevas tiempo sin entrenar')).toBe(true);
    });

    it('racha semanal', () => {
        expect(weekStreak(workouts, today)).toBeGreaterThanOrEqual(4);
        expect(weekStreak([], today)).toBe(0);
    });

    it('biblioteca con ids únicos', () => {
        expect(new Set(EXERCISES.map((e) => e.id)).size).toBe(EXERCISES.length);
    });
});
