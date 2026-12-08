import * as z from 'zod/v4';
import { analyzeFood, AIError } from '../../../../lib/server/ai.js';
import { checkRateLimit, errorResponse, readJson } from '../../../../lib/server/http.js';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MAX_BODY = 8 * 1024 * 1024; // ~6 MB de imagen en base64

const Body = z
    .object({
        imageBase64: z.string().max(MAX_BODY).optional(),
        mediaType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'image/gif']).optional(),
        text: z.string().max(1000).optional()
    })
    .refine((b) => b.imageBase64 || (b.text && b.text.trim().length >= 3), { message: 'Envía una foto o una descripción.' })
    .refine((b) => !b.imageBase64 || b.mediaType, { message: 'Falta el tipo de imagen.' });

export async function POST(request) {
    try {
        checkRateLimit(request);
        const json = await readJson(request, MAX_BODY);
        const parsed = Body.safeParse(json);
        if (!parsed.success) throw new AIError(parsed.error.issues[0]?.message ?? 'Petición no válida.', 400);
        const body = parsed.data;
        if (body.imageBase64 && !/^[A-Za-z0-9+/=]+$/.test(body.imageBase64.slice(0, 1000))) {
            throw new AIError('La imagen no está codificada correctamente.', 400);
        }
        const result = await analyzeFood({ imageBase64: body.imageBase64, mediaType: body.mediaType, text: body.text?.trim() });
        return Response.json(result);
    } catch (err) {
        return errorResponse(err);
    }
}
