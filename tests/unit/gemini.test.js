import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { analyzeFood, activeModels, isAIConfigured } from '../../lib/server/ai.js';
import { geminiPing, geminiSchema, geminiStructuredCall } from '../../lib/server/gemini.js';
import { FoodAnalysisSchema, DietPlanSchema } from '../../lib/ai-schemas.js';

const FOOD = { isFood: true, description: 'Arroz chaufa', items: [{ name: 'Arroz frito', estimatedGrams: 250, confidence: 'media', per100: { kcal: 170, protein: 6, carbs: 24, fat: 6, fiber: 1 }, notes: '' }], warnings: [] };
const ok = (obj) => Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(obj) }] } }] });

describe('Gemini', () => {
    let prev;
    beforeEach(() => {
        prev = { g: process.env.GEMINI_API_KEY, a: process.env.ANTHROPIC_API_KEY };
        process.env.GEMINI_API_KEY = 'AIzaTEST';
    });
    afterEach(() => {
        vi.unstubAllGlobals();
        if (prev.g === undefined) delete process.env.GEMINI_API_KEY;
        else process.env.GEMINI_API_KEY = prev.g;
        if (prev.a === undefined) delete process.env.ANTHROPIC_API_KEY;
        else process.env.ANTHROPIC_API_KEY = prev.a;
    });

    it('esquema JSON sin claves que Gemini no admite', () => {
        const s = JSON.stringify(geminiSchema(DietPlanSchema));
        expect(s).not.toContain('$schema');
        expect(s).not.toContain('additionalProperties');
        expect(geminiSchema(FoodAnalysisSchema).properties.items.type).toBe('array');
    });

    it('envía la foto y la clave en la cabecera, y valida la respuesta', async () => {
        const fetchImpl = vi.fn().mockResolvedValue(ok(FOOD));
        const r = await geminiStructuredCall({ system: 'sys', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'AAAA' } }, { type: 'text', text: 'Analiza' }], schema: FoodAnalysisSchema, fetchImpl });
        expect(r.items[0].name).toBe('Arroz frito');
        const [url, init] = fetchImpl.mock.calls[0];
        expect(url).toMatch(/models\/gemini-flash-latest:generateContent$/);
        expect(init.headers['x-goog-api-key']).toBe('AIzaTEST');
        const body = JSON.parse(init.body);
        expect(body.contents[0].parts[0]).toEqual({ inlineData: { mimeType: 'image/jpeg', data: 'AAAA' } });
        expect(body.generationConfig.responseMimeType).toBe('application/json');
        expect(url).not.toContain('AIzaTEST');
    });

    it('si el modelo no admite fijar el razonamiento, repite sin esa opción', async () => {
        const fetchImpl = vi
            .fn()
            .mockResolvedValueOnce(Response.json({ error: { message: 'Thinking budget is not supported for this model.' } }, { status: 400 }))
            .mockResolvedValueOnce(ok(FOOD));
        const r = await geminiStructuredCall({ system: 's', content: [{ type: 'text', text: 'x' }], schema: FoodAnalysisSchema, fetchImpl });
        expect(r.isFood).toBe(true);
        expect(JSON.parse(fetchImpl.mock.calls[0][1].body).generationConfig.thinkingConfig).toEqual({ thinkingBudget: 0 });
        expect(JSON.parse(fetchImpl.mock.calls[1][1].body).generationConfig.thinkingConfig).toBeUndefined();
    });

    it('si el esquema nativo no se admite o el modelo no existe, se adapta', async () => {
        const fetchImpl = vi
            .fn()
            .mockResolvedValueOnce(Response.json({ error: { message: 'Invalid JSON payload received. Unknown name "responseJsonSchema"' } }, { status: 400 }))
            .mockResolvedValueOnce(Response.json({ error: { message: 'models/gemini-flash-latest is not found' } }, { status: 404 }))
            .mockResolvedValueOnce(Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '```json\n' + JSON.stringify(FOOD) + '\n```' }] } }] }));
        const r = await geminiStructuredCall({ system: 's', content: [{ type: 'text', text: 'x' }], schema: FoodAnalysisSchema, fetchImpl });
        expect(r.items).toHaveLength(1);
        const second = JSON.parse(fetchImpl.mock.calls[1][1].body);
        expect(second.generationConfig.responseJsonSchema).toBeUndefined();
        expect(second.systemInstruction.parts[0].text).toContain('JSON Schema');
        expect(fetchImpl.mock.calls[2][0]).toMatch(/gemini-2\.5-flash:generateContent$/);
    });

    it('si fallan Gemini y Claude, se muestra el error de Gemini', async () => {
        process.env.ANTHROPIC_API_KEY = 'sk-ant-test';
        vi.stubGlobal(
            'fetch',
            vi.fn().mockImplementation(async (url) =>
                String(url).includes('generativelanguage')
                    ? Response.json({ error: { message: 'quota' } }, { status: 429 })
                    : Response.json({ type: 'error', error: { type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API.' } }, { status: 400 })
            )
        );
        await expect(analyzeFood({ text: 'arroz chaufa' })).rejects.toThrow(/límite gratuito de Gemini.*Claude no tiene saldo/);
    });

    it('comprobación rápida de la clave', async () => {
        expect(await geminiPing({ fetchImpl: async () => ok({ a: 1 }) })).toMatchObject({ ok: true });
        expect(await geminiPing({ fetchImpl: async () => Response.json({ error: { message: 'models/x is not found' } }, { status: 404 }) })).toMatchObject({ ok: false, status: 404, error: expect.stringMatching(/not found/) });
    });

    it('límite gratuito agotado y respuestas no válidas', async () => {
        const call = (res) => geminiStructuredCall({ system: 's', content: [{ type: 'text', text: 'x' }], schema: FoodAnalysisSchema, fetchImpl: async () => res });
        await expect(call(Response.json({ error: { message: 'quota' } }, { status: 429 }))).rejects.toMatchObject({ status: 429, message: expect.stringMatching(/límite gratuito/) });
        await expect(call(ok({ nada: true }))).rejects.toThrow(/formato inesperado/);
        await expect(call(Response.json({ candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [] } }] }))).rejects.toThrow(/incompleta/);
        await expect(call(Response.json({ error: { message: 'API key not valid' } }, { status: 400 }))).rejects.toThrow(/clave de Gemini/);
    });

    it('la app usa Gemini primero y Claude como respaldo', async () => {
        process.env.ANTHROPIC_API_KEY = 'sk-ant-test';
        expect(isAIConfigured()).toBe(true);
        expect(activeModels()[0]).toBe('gemini-flash-latest');
        expect(activeModels()).toHaveLength(2);
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(ok(FOOD)));
        const r = await analyzeFood({ text: 'arroz chaufa' });
        expect(r.description).toBe('Arroz chaufa');
        delete process.env.ANTHROPIC_API_KEY;
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({}, { status: 429 })));
        await expect(analyzeFood({ text: 'x' })).rejects.toMatchObject({ status: 429 });
    });
});
