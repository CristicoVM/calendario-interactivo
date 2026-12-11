// Google Gemini (API de Google AI Studio) como proveedor de IA alternativo.
// Requiere GEMINI_API_KEY. Modelo: GEMINI_MODEL (por defecto el último "flash").
// Salida estructurada con responseJsonSchema y validación con el mismo esquema zod.

import * as z from 'zod/v4';
import { AIError } from './ai-error.js';

export const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-flash-latest';
const FALLBACK_MODEL = 'gemini-2.5-flash';
const BASE = process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta';

export const isGeminiConfigured = () => Boolean(process.env.GEMINI_API_KEY);

/** Esquema JSON para Gemini (sin las claves que no admite). */
export function geminiSchema(schema) {
    const json = z.toJSONSchema(schema);
    const clean = (node) => {
        if (Array.isArray(node)) return node.map(clean);
        if (!node || typeof node !== 'object') return node;
        const out = {};
        for (const [k, v] of Object.entries(node)) {
            if (k === '$schema' || k === 'additionalProperties') continue;
            out[k] = clean(v);
        }
        return out;
    };
    return clean(json);
}

/** Bloques de contenido (formato de la app) → partes de Gemini. */
function toParts(content) {
    return content.map((b) =>
        b.type === 'image' ? { inlineData: { mimeType: b.source.media_type, data: b.source.data } } : { text: b.text }
    );
}

const safe = (s) => String(s ?? '').replace(/AIza[\w-]{20,}/g, '[clave]').slice(0, 220);

/** Presupuesto de razonamiento: poco o nada para respuestas rápidas (la función del servidor tiene un tiempo máximo). */
const THINKING = { low: 0, medium: 0, high: 1024 };

export async function geminiStructuredCall({ system, content, schema, effort = 'medium', timeoutMs = 90_000, fetchImpl = fetch }) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) throw new AIError('Gemini no está configurado (falta GEMINI_API_KEY).', 503);
    const deadline = Date.now() + timeoutMs;
    const send = async ({ thinking = true, nativeSchema = true, model = GEMINI_MODEL } = {}) => {
        const generationConfig = { responseMimeType: 'application/json', maxOutputTokens: 16000 };
        let sys = system;
        // Sin esquema nativo, el esquema va en las instrucciones y se valida igual con zod.
        if (nativeSchema) generationConfig.responseJsonSchema = geminiSchema(schema);
        else sys = `${system}\n\nResponde SOLO con un objeto JSON que cumpla este JSON Schema:\n${JSON.stringify(geminiSchema(schema))}`;
        if (thinking) generationConfig.thinkingConfig = { thinkingBudget: THINKING[effort] ?? 0 };
        try {
            const res = await fetchImpl(`${BASE}/models/${encodeURIComponent(model)}:generateContent`, {
                method: 'POST',
                headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
                body: JSON.stringify({
                    systemInstruction: { parts: [{ text: sys }] },
                    contents: [{ role: 'user', parts: toParts(content) }],
                    generationConfig
                }),
                signal: AbortSignal.timeout(Math.max(1000, deadline - Date.now()))
            });
            return { res, data: await res.json().catch(() => ({})) };
        } catch (err) {
            if (err?.name === 'TimeoutError' || err?.name === 'AbortError') throw new AIError('La IA tardó demasiado en responder. Inténtalo de nuevo.', 504);
            throw new AIError('No se pudo conectar con Gemini.', 502);
        }
    };
    const opts = { thinking: true, nativeSchema: true, model: GEMINI_MODEL };
    let { res, data } = await send(opts);
    // Reintentos ante incompatibilidades del modelo (no ante clave inválida ni límite):
    for (let i = 0; i < 3 && !res.ok; i++) {
        const msg = String(data?.error?.message ?? '');
        if (res.status === 400 && /thinking/i.test(msg) && opts.thinking) opts.thinking = false;
        else if (res.status === 400 && !/api key/i.test(msg) && opts.nativeSchema) opts.nativeSchema = false;
        else if (res.status === 404 && opts.model !== FALLBACK_MODEL) opts.model = FALLBACK_MODEL;
        else break;
        console.warn('[ai] gemini retry:', res.status, safe(msg));
        ({ res, data } = await send(opts));
    }
    if (!res.ok) {
        const msg = safe(data?.error?.message);
        console.error('[ai] gemini failed:', res.status, msg);
        if (res.status === 429) throw new AIError('Se ha alcanzado el límite gratuito de Gemini por ahora. Inténtalo más tarde.', 429);
        if (res.status === 400 && /api key/i.test(msg)) throw new AIError('La clave de Gemini no es válida.', 502);
        if (res.status === 401 || res.status === 403) throw new AIError('La clave de Gemini no es válida o no tiene permiso.', 502);
        throw new AIError(`Gemini rechazó la petición${msg ? `: ${msg}` : ''}.`, res.status === 400 ? 400 : 502);
    }
    if (data?.promptFeedback?.blockReason) throw new AIError('La IA no ha podido procesar esta petición.', 422);
    const cand = data?.candidates?.[0];
    if (cand?.finishReason === 'MAX_TOKENS') throw new AIError('La respuesta de la IA quedó incompleta. Inténtalo de nuevo.', 502);
    if (cand?.finishReason && !['STOP', 'FINISH_REASON_UNSPECIFIED'].includes(cand.finishReason)) {
        throw new AIError('La IA no ha podido procesar esta petición.', 422);
    }
    const text = (cand?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '').join('');
    let parsed;
    try {
        parsed = schema.parse(JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/g, '')));
    } catch {
        throw new AIError('La IA devolvió una respuesta con un formato inesperado.', 502);
    }
    return parsed;
}

/** Comprobación rápida de la clave y el modelo (para /api/ai/status?check=1). */
export async function geminiPing({ fetchImpl = fetch } = {}) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) return { ok: false, error: 'Falta GEMINI_API_KEY.' };
    const started = Date.now();
    try {
        const res = await fetchImpl(`${BASE}/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
            body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Responde solo: OK' }] }], generationConfig: { maxOutputTokens: 200 } }),
            signal: AbortSignal.timeout(15_000)
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return { ok: false, status: res.status, error: safe(data?.error?.message) || `HTTP ${res.status}` };
        return { ok: true, ms: Date.now() - started };
    } catch (err) {
        return { ok: false, error: err?.name === 'TimeoutError' ? 'Sin respuesta en 15 s.' : 'No se pudo conectar con Gemini.' };
    }
}
