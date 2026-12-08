import { AIError } from './ai.js';

// Limitador de peticiones en memoria (por instancia). Protege la clave de API
// frente a abusos básicos; para producción con mucho tráfico conviene uno compartido.
const buckets = new Map();
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = Number(process.env.AI_RATE_LIMIT_PER_MINUTE || 15);

export function checkRateLimit(request) {
    const ip = request.headers.get('x-nf-client-connection-ip') || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
    const now = Date.now();
    const b = buckets.get(ip);
    if (!b || now - b.start > WINDOW_MS) {
        buckets.set(ip, { start: now, count: 1 });
        return;
    }
    b.count++;
    if (b.count > MAX_PER_WINDOW) throw new AIError('Demasiadas peticiones. Espera un minuto e inténtalo de nuevo.', 429);
}

export async function readJson(request, maxBytes) {
    const len = Number(request.headers.get('content-length') || 0);
    if (len > maxBytes) throw new AIError('La petición es demasiado grande.', 413);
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
    const message = err instanceof AIError ? err.message : 'Error interno del servidor.';
    if (!(err instanceof AIError)) console.error(err);
    return Response.json({ error: message }, { status });
}
