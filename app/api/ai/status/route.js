import { activeModels, isAIConfigured } from '../../../../lib/server/ai.js';

export const dynamic = 'force-dynamic';

export function GET() {
    const models = activeModels();
    return Response.json({ configured: isAIConfigured(), model: models[0] ?? null, models });
}
