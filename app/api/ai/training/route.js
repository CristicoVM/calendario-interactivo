import * as z from 'zod/v4';
import { analyzeTrainingAI, AIError } from '../../../../lib/server/ai.js';
import { checkRateLimit, errorResponse, readJson } from '../../../../lib/server/http.js';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

// El cliente envía un resumen numérico (no los registros completos).
const Body = z.object({
    today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    profile: z.record(z.string(), z.unknown()),
    training: z.record(z.string(), z.unknown()),
    nutrition: z.record(z.string(), z.unknown()),
    weight: z.record(z.string(), z.unknown())
});

export async function POST(request) {
    try {
        checkRateLimit(request);
        const json = await readJson(request, 200_000);
        const parsed = Body.safeParse(json);
        if (!parsed.success) throw new AIError('Resumen de datos no válido.', 400);
        const result = await analyzeTrainingAI(parsed.data);
        return Response.json(result);
    } catch (err) {
        return errorResponse(err);
    }
}
