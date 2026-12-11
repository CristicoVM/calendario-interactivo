import { activeModels, isAIConfigured } from '../../../../lib/server/ai.js';
import { geminiPing, isGeminiConfigured } from '../../../../lib/server/gemini.js';
import { checkRateLimit, errorResponse } from '../../../../lib/server/http.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
    const models = activeModels();
    const body = { configured: isAIConfigured(), model: models[0] ?? null, models };
    // ?check=1 prueba de verdad la clave de Gemini (sin mostrarla).
    if (new URL(request.url).searchParams.get('check') && isGeminiConfigured()) {
        try {
            checkRateLimit(request);
        } catch (err) {
            return errorResponse(err);
        }
        body.gemini = await geminiPing();
    }
    return Response.json(body);
}
