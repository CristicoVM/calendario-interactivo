import { changePassword, publicUser, requireUser, sessionCookie } from '../../../../lib/server/auth.js';
import { checkRateLimit, checkSameOrigin, errorResponse, readJson } from '../../../../lib/server/http.js';

export const dynamic = 'force-dynamic';

export async function POST(request) {
    try {
        checkSameOrigin(request);
        const user = await requireUser(request);
        checkRateLimit(request, { bucket: 'password', key: user.id, max: 10, windowMs: 900_000 });
        const { current, next } = await readJson(request, 10_000);
        const updated = await changePassword(user, String(current ?? ''), next);
        // La versión de sesión cambia: el resto de dispositivos tendrán que volver a entrar.
        return Response.json({ user: publicUser(updated) }, { headers: { 'Set-Cookie': sessionCookie(updated) } });
    } catch (err) {
        return errorResponse(err);
    }
}
