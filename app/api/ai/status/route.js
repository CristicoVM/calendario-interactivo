import { isAIConfigured, MODEL } from '../../../../lib/server/ai.js';

export const dynamic = 'force-dynamic';

export function GET() {
    return Response.json({ configured: isAIConfigured(), model: isAIConfigured() ? MODEL : null });
}
