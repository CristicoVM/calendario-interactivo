import { describe, expect, it, vi } from 'vitest';
import { normalizeFoodAnalysis, normalizeFoodItem } from '../../lib/ai-normalize.js';
import { analyzeFood, analyzeTrainingAI, AIError } from '../../lib/server/ai.js';
import { buildAnalysisInput } from '../../lib/analysis-input.js';
import * as S from '../../lib/state.js';
import { TrainingAnalysisSchema, FoodAnalysisSchema } from '../../lib/ai-schemas.js';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';

describe('saneado de la respuesta de la IA', () => {
    it('mantiene valores coherentes', () => {
        const it = normalizeFoodItem({ name: 'Arroz', estimatedGrams: 150.4, confidence: 'alta', per100: { kcal: 130, protein: 2.7, carbs: 28.2, fat: 0.3, fiber: 0.4 }, notes: '' });
        expect(it.per100.kcal).toBe(130);
        expect(it.estimatedGrams).toBe(150);
        expect(it.notes).toBe('');
    });
    it('recalcula kcal incoherentes y acota valores', () => {
        const it = normalizeFoodItem({ name: 'X', estimatedGrams: -5, confidence: 'rara', per100: { kcal: 900, protein: 10, carbs: 10, fat: 1, fiber: 50 }, notes: 'nota' });
        expect(it.per100.kcal).toBe(89);
        expect(it.per100.fiber).toBe(10);
        expect(it.estimatedGrams).toBe(1);
        expect(it.confidence).toBe('baja');
        expect(it.notes).toMatch(/recalculadas/);
    });
    it('escala macros imposibles', () => {
        const it = normalizeFoodItem({ name: 'X', estimatedGrams: 10, confidence: 'media', per100: { kcal: 500, protein: 60, carbs: 60, fat: 0, fiber: 0 }, notes: '' });
        expect(it.per100.protein + it.per100.carbs).toBeLessThanOrEqual(100.1);
    });
    it('isFood falso si no hay elementos', () => {
        expect(normalizeFoodAnalysis({ isFood: true, items: [], description: '', warnings: [] }).isFood).toBe(false);
    });
});

describe('esquemas de salida estructurada', () => {
    it('se convierten a JSON Schema para la API', () => {
        const f = betaZodOutputFormat(FoodAnalysisSchema);
        expect(f.type).toBe('json_schema');
        expect(f.schema.properties.items.type).toBe('array');
        expect(betaZodOutputFormat(TrainingAnalysisSchema).schema.required).toContain('recommendations');
    });
});

function fakeClient(response) {
    const parse = vi.fn().mockResolvedValue(response);
    return { client: { beta: { messages: { parse } } }, parse };
}

describe('llamada a la API (cliente simulado)', () => {
    it('envía la imagen y el formato estructurado, y normaliza la respuesta', async () => {
        const { client, parse } = fakeClient({
            stop_reason: 'end_turn',
            parsed_output: {
                isFood: true,
                description: 'Plato de arroz con pollo',
                items: [{ name: 'Arroz blanco cocido', estimatedGrams: 180, confidence: 'media', per100: { kcal: 130, protein: 2.7, carbs: 28.2, fat: 0.3, fiber: 0.4 }, notes: '' }],
                warnings: []
            }
        });
        const r = await analyzeFood({ imageBase64: 'AAAA', mediaType: 'image/jpeg' }, { client });
        expect(r.items[0].estimatedGrams).toBe(180);
        const params = parse.mock.calls[0][0];
        expect(params.model).toBe('claude-opus-5-5');
        expect(params.messages[0].content[0]).toEqual({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'AAAA' } });
        expect(params.output_config.format.type).toBe('json_schema');
        expect(params.fallbacks).toBe('default');
        expect(params.thinking).toBeUndefined();
    });
    it('gestiona rechazos y salidas no válidas', async () => {
        await expect(analyzeFood({ text: 'pizza' }, fakeClient({ stop_reason: 'refusal', parsed_output: null })) ).rejects.toBeInstanceOf(AIError);
        await expect(analyzeFood({ text: 'pizza' }, fakeClient({ stop_reason: 'end_turn', parsed_output: null }))).rejects.toThrow(/formato/);
        await expect(analyzeFood({ text: 'pizza' }, fakeClient({ stop_reason: 'max_tokens', parsed_output: null }))).rejects.toThrow(/incompleta/);
    });
    it('si la cuenta no admite los modelos de respaldo, reintenta sin ellos', async () => {
        const Anthropic = (await import('@anthropic-ai/sdk')).default;
        const bad = (msg) => new Anthropic.BadRequestError(400, { type: 'error', error: { type: 'invalid_request_error', message: msg } }, msg, new Headers());
        const ok = { stop_reason: 'end_turn', parsed_output: { isFood: true, description: 'x', items: [{ name: 'Arroz', estimatedGrams: 100, confidence: 'alta', per100: { kcal: 130, protein: 2.7, carbs: 28, fat: 0.3, fiber: 0.4 }, notes: '' }], warnings: [] } };
        const parse = vi.fn().mockRejectedValueOnce(bad('fallbacks: not supported')).mockResolvedValueOnce(ok);
        const r = await analyzeFood({ text: 'arroz' }, { client: { beta: { messages: { parse } } } });
        expect(r.items).toHaveLength(1);
        expect(parse.mock.calls[1][0].fallbacks).toBeUndefined();
        expect(parse.mock.calls[1][0].betas).toBeUndefined();
        // Si vuelve a fallar, se muestra el motivo real (sin claves)
        const parse2 = vi.fn().mockRejectedValue(bad('model: not available sk-ant-abc123'));
        await expect(analyzeFood({ text: 'arroz' }, { client: { beta: { messages: { parse: parse2 } } } })).rejects.toThrow(/rechazó la petición: model: not available \[clave\]/);
    });
    it('sin clave configurada devuelve 503', async () => {
        const prev = process.env.ANTHROPIC_API_KEY;
        delete process.env.ANTHROPIC_API_KEY;
        await expect(analyzeFood({ text: 'pizza' })).rejects.toMatchObject({ status: 503 });
        if (prev) process.env.ANTHROPIC_API_KEY = prev;
    });
    it('análisis de entrenamiento con resumen de datos reales', async () => {
        let s = S.setProfile(S.initialState(), { name: 'Privado', sex: 'male', birthDate: '1990-01-01', heightCm: 180, activity: 'moderate', goal: 'gain', rateKgPerWeek: 0.25 }, 75);
        s = S.saveWorkout(s, { date: s.weights[0].date, type: 'strength', durationMin: 60, rpe: 8, exercises: [{ exerciseId: 'sentadilla', name: 'Sentadilla', muscle: 'quads', sets: [{ reps: 5, weightKg: 100 }] }] }, 300);
        const input = buildAnalysisInput(s, s.weights[0].date);
        expect(JSON.stringify(input)).not.toContain('Privado');
        expect(input.training.sessions).toBe(1);
        expect(input.training.sessionsDetail[0].exercises[0]).toBe('Sentadilla: 5×100kg');
        const { client, parse } = fakeClient({ stop_reason: 'end_turn', parsed_output: { summary: 'ok', strengths: [], improvements: [], recommendations: [], nextWeekPlan: [], nutritionNotes: '' } });
        const r = await analyzeTrainingAI(input, { client });
        expect(r.summary).toBe('ok');
        expect(parse.mock.calls[0][0].messages[0].content[0].text).toContain('Sentadilla');
    });
});
