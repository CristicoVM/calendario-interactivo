import { accountsStatus, currentUser, publicUser } from '../../../../lib/server/auth.js';
import { errorResponse } from '../../../../lib/server/http.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
    try {
        const user = await currentUser(request);
        const status = accountsStatus();
        return Response.json(
            { accounts: { configured: status.configured, reason: status.reason ?? null }, user: user ? publicUser(user) : null },
            { headers: { 'Cache-Control': 'no-store' } }
        );
    } catch (err) {
        return errorResponse(err);
    }
}
