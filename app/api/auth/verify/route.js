import { consumeUserToken, markEmailVerified, publicUser } from '../../../../lib/server/auth.js';
import { checkRateLimit, checkSameOrigin, errorResponse, readJson } from '../../../../lib/server/http.js';

export const dynamic = 'force-dynamic';

/** Confirma el email con el enlace del correo (funciona aunque no haya sesión en este dispositivo). */
export async function POST(request) {
    try {
        checkSameOrigin(request);
        checkRateLimit(request, { bucket: 'verify', max: 30, windowMs: 900_000 });
        const { token } = await readJson(request, 2_000);
        const user = await markEmailVerified(await consumeUserToken('verify', token));
        return Response.json({ user: publicUser(user) });
    } catch (err) {
        return errorResponse(err);
    }
}
