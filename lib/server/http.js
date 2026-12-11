import { AIError } from './ai.js';

// Limitador de peticiones en memoria (por instancia). Protege la clave de API
// frente a abusos básicos; para producción con mucho tráfico conviene uno compartido.
const buckets = new Map();
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = Number(process.env.AI_RATE_LIMIT_PER_MINUTE || 15);

export { AIError as HttpError };

export function clientIp(request) {
    return request.headers.get('x-nf-client-connection-ip') || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
}

/**
 * Cuenta peticiones por clave (por defecto la IP) en una ventana de tiempo.
 * `bucket` separa contadores (IA, inicio de sesión, códigos de barras...).
 */
export function checkRateLimit(request, { bucket = 'ai', key, max = MAX_PER_WINDOW, windowMs = WINDOW_MS, message } = {}) {
    const id = `${bucket}:${key ?? clientIp(request)}`;
    const now = Date.now();
    const b = buckets.get(id);
    if (!b || now - b.start > windowMs) {
        buckets.set(id, { start: now, count: 1 });
        if (buckets.size > 10_000) for (const [k, v] of buckets) if (now - v.start > windowMs) buckets.delete(k);
        return;
    }
    b.count++;
    if (b.count > max) throw new AIError(message ?? 'Demasiadas peticiones. Espera un minuto e inténtalo de nuevo.', 429);
}

/** Rechaza peticiones que cambian datos si vienen de otro origen (protección CSRF). */
export function checkSameOrigin(request) {
    const origin = request.headers.get('origin');
    if (!origin) return;
    const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
    let originHost;
    try {
        originHost = new URL(origin).host;
    } catch {
        throw new AIError('Origen no válido.', 403);
    }
    if (host && originHost !== host) throw new AIError('Origen no permitido.', 403);
}

export async function readJson(request, maxBytes) {
    const len = Number(request.headers.get('content-length') || 0);
    if (len > maxBytes) throw new AIError('La petición es demasiado grande.', 413);
    const type = request.headers.get('content-type') || '';
    if (!type.includes('application/json')) throw new AIError('Se esperaba JSON.', 415);
    const text = await request.text();
    if (text.length > maxBytes) throw new AIError('La petición es demasiado grande.', 413);
    try {
        return JSON.parse(text);
    } catch {
        throw new AIError('JSON no válido.', 400);
    }
}

export function errorResponse(err) {
    const status = err instanceof AIError ? err.status : 500;
    // Detalle técnico breve (sin datos sensibles) para poder diagnosticar desde la app.
    const detail = String(err?.message ?? '').replace(/[A-Za-z0-9_-]{32,}/g, '…').slice(0, 160);
    const message = err instanceof AIError ? err.message : `Error interno del servidor${detail ? ` (${err?.name ?? 'Error'}: ${detail})` : ''}.`;
    if (!(err instanceof AIError)) console.error(err);
    return Response.json({ error: message }, { status });
}
