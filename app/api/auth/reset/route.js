import { consumeUserToken, publicUser, resetPassword, sessionCookie } from '../../../../lib/server/auth.js';
import { checkRateLimit, checkSameOrigin, errorResponse, readJson } from '../../../../lib/server/http.js';

export const dynamic = 'force-dynamic';

/** Nueva contraseña con el enlace del correo. Deja la sesión iniciada en este dispositivo. */
export async function POST(request) {
    try {
        checkSameOrigin(request);
        checkRateLimit(request, { bucket: 'reset', max: 20, windowMs: 900_000 });
        const { token, password } = await readJson(request, 5_000);
        const user = await consumeUserToken('reset', token);
        const updated = await resetPassword(user, password);
        return Response.json({ user: publicUser(updated) }, { headers: { 'Set-Cookie': sessionCookie(updated) } });
    } catch (err) {
        return errorResponse(err);
    }
}
