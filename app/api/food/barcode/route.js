import { checkRateLimit, errorResponse } from '../../../../lib/server/http.js';
import { lookupBarcode } from '../../../../lib/server/off.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
    try {
        checkRateLimit(request, { bucket: 'barcode', max: 60 });
        const code = new URL(request.url).searchParams.get('code') ?? '';
        const result = await lookupBarcode(code);
        return Response.json({ code, ...result }, { status: result.found ? 200 : 404 });
    } catch (err) {
        return errorResponse(err);
    }
}
