import { describe, expect, it, vi } from 'vitest';
import * as S from '../../lib/state.js';
import { buildDietInput, optionToMeal, DEFAULT_PREFS } from '../../lib/diet.js';
import { generateDietPlan } from '../../lib/server/ai.js';
import { DietPlanSchema } from '../../lib/ai-schemas.js';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { recommendWorkout } from '../../lib/recommend.js';
import { createStepDetector, metOf, sessionToWorkout, strideM, treadmillSessions, vo2 } from '../../lib/cardio.js';
import { estimateWorkoutKcal } from '../../lib/training.js';
import { reminderDue, reminderPlan, waterReminderConfig } from '../../lib/water-reminder.js';

const profileState = () => S.setProfile(S.initialState(), { name: 'Privado', sex: 'male', birthDate: '1990-01-01', heightCm: 180, activity: 'moderate', goal: 'lose', rateKgPerWeek: 0.5 }, 80);

describe('plan nutricional', () => {
    it('envía objetivos y preferencias sin el nombre, y quita proteínas animales si es vegano', () => {
        const s = profileState();
        const input = buildDietInput(s, { ...DEFAULT_PREFS, dietType: 'vegana', proteins: ['Pollo', 'Tofu', 'Lentejas'] }, s.weights[0].date);
        expect(JSON.stringify(input)).not.toContain('Privado');
        expect(input.targets.kcal).toBeGreaterThan(1500);
        expect(input.profile.weightKg).toBe(80);
        expect(input.preferences.proteins).toEqual(['Tofu', 'Lentejas']);
    });
    it('convierte una opción del plan en un registro válido del diario', () => {
        const meal = optionToMeal({ title: 'Avena con yogur', ingredients: [{ food: 'Avena', grams: 60 }, { food: 'Yogur', grams: 150 }], kcal: 420, protein: 25, carbs: 55, fat: 10 }, 'breakfast', '2026-12-10');
        const s = S.addMeal(S.initialState(), meal);
        expect(s.meals[0]).toMatchObject({ name: 'Avena con yogur', grams: 210, mealType: 'breakfast' });
        expect(Math.round((s.meals[0].per100.kcal * 210) / 100)).toBe(420);
    });
    it('pide el plan a la IA con el esquema estructurado', async () => {
        expect(betaZodOutputFormat(DietPlanSchema).type).toBe('json_schema');
        const plan = { summary: 'ok', dailyTargets: { kcal: 2000, protein: 150, carbs: 200, fat: 60 }, meals: [], shoppingList: [], tips: [], warnings: [] };
        const parse = vi.fn().mockResolvedValue({ stop_reason: 'end_turn', parsed_output: plan });
        const r = await generateDietPlan({ targets: plan.dailyTargets, profile: {}, preferences: DEFAULT_PREFS }, { client: { beta: { messages: { parse } } } });
        expect(r.summary).toBe('ok');
        expect(parse.mock.calls[0][0].messages[0].content[0].text).toContain('Pollo');
    });
});

describe('rutina con los músculos elegidos', () => {
    it('solo propone ejercicios de los músculos marcados', () => {
        const r = recommendWorkout([], '2026-12-10', { muscles: ['chest', 'shoulders', 'quads'] });
        expect(r.dayId).toBe('custom');
        expect(r.day.label).toBe('A tu medida: pecho, hombros y cuádriceps');
        expect(new Set(r.items.map((i) => i.exercise.muscle))).toEqual(new Set(['chest', 'shoulders', 'quads']));
        expect(r.items).toHaveLength(6);
        expect(recommendWorkout([], '2026-12-10', { muscles: ['biceps'] }).items.length).toBeGreaterThanOrEqual(2);
    });
});

describe('cardio', () => {
    it('ecuaciones ACSM: subir pendiente gasta más que caminar en llano', () => {
        expect(vo2(5, 0)).toBeCloseTo(11.83, 1);
        expect(metOf(5.5, 9)).toBeGreaterThan(metOf(5.5, 0) * 2);
        expect(vo2(10, 0)).toBeCloseTo(36.83, 1);
    });
    it('sesiones de cinta por nivel y objetivo, con velocidad e inclinación', () => {
        const [first] = treadmillSessions({ level: 'beginner', goal: 'lose', weightKg: 80 });
        expect(first.id).toBe('incline');
        expect(first.segments.every((s) => s.speedKmh > 0 && s.inclinePct >= 0)).toBe(true);
        expect(first.kcal).toBeGreaterThan(150);
        const w = sessionToWorkout(first);
        const s = S.saveWorkout(S.initialState(), { ...w, date: '2026-12-10' }, 0);
        expect(s.workouts[0]).toMatchObject({ activityId: 'cinta', met: first.met });
        expect(estimateWorkoutKcal({ ...w, durationMin: 30 }, 80)).toBe(Math.round((first.met - 1) * 80 * 0.5));
    });
    it('cuenta pasos con el acelerómetro e ignora el ruido', () => {
        const d = createStepDetector();
        let t = 0;
        for (let i = 0; i < 500; i++) d.push(0.05 * Math.sin(i), 9.81 + 0.2 * Math.sin(i * 1.7), 0, (t += 20)); // quieto
        expect(d.steps).toBe(0);
        for (let i = 0; i < 1500; i++) {
            t += 20;
            d.push(0, 9.81 + 3 * Math.max(0, Math.sin((2 * Math.PI * 1.8 * t) / 1000)), 0, t); // 30 s a 1,8 pasos/s
        }
        expect(d.steps).toBeGreaterThanOrEqual(52);
        expect(d.steps).toBeLessThanOrEqual(56);
        expect(strideM(180)).toBeCloseTo(0.747, 2);
        const s = S.saveWorkout(S.initialState(), { type: 'cardio', activityId: 'caminar', date: '2026-12-10', durationMin: 20, steps: 2400, distanceKm: 1.8 }, 0);
        expect(s.workouts[0].steps).toBe(2400);
    });
});

describe('recordatorios de agua', () => {
    const at = (h, m = 0) => new Date(2026, 11, 10, h, m);
    it('avisa en el horario, respetando el intervalo y hasta llegar al objetivo', () => {
        const cfg = waterReminderConfig({ waterReminder: { enabled: true, everyMin: 60, ml: 250, from: '08:00', to: '22:00' } });
        expect(reminderDue(cfg, { now: at(10), lastAt: at(9).getTime() })).toBe(true);
        expect(reminderDue(cfg, { now: at(10), lastAt: at(9, 30).getTime() })).toBe(false);
        expect(reminderDue(cfg, { now: at(23), lastAt: 0 })).toBe(false);
        expect(reminderDue(cfg, { now: at(10), lastAt: 0, drankMl: 2500, goalMl: 2500 })).toBe(false);
        expect(reminderDue({ ...cfg, enabled: false }, { now: at(10) })).toBe(false);
        expect(reminderPlan(cfg, 3000)).toEqual({ count: 14, totalMl: 3500, coversGoal: true });
    });
});
