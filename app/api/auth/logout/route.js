import { bumpSessionVersion, clearSessionCookie, currentUser } from '../../../../lib/server/auth.js';
import { checkSameOrigin, errorResponse } from '../../../../lib/server/http.js';

export const dynamic = 'force-dynamic';

export async function POST(request) {
    try {
        checkSameOrigin(request);
        const everywhere = new URL(request.url).searchParams.get('everywhere') === '1';
        if (everywhere) {
            const user = await currentUser(request);
            if (user) await bumpSessionVersion(user);
        }
        return Response.json({ ok: true }, { headers: { 'Set-Cookie': clearSessionCookie() } });
    } catch (err) {
        return errorResponse(err);
    }
}
