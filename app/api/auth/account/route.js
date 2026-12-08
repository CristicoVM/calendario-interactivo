import { clearSessionCookie, deleteUser, requireUser, verifyPassword } from '../../../../lib/server/auth.js';
import { checkRateLimit, checkSameOrigin, errorResponse, HttpError, readJson } from '../../../../lib/server/http.js';

export const dynamic = 'force-dynamic';

export async function DELETE(request) {
    try {
        checkSameOrigin(request);
        const user = await requireUser(request);
        checkRateLimit(request, { bucket: 'delete', key: user.id, max: 10, windowMs: 900_000 });
        const { password } = await readJson(request, 10_000);
        if (!(await verifyPassword(String(password ?? ''), user.password))) throw new HttpError('La contraseña no es correcta.', 400);
        await deleteUser(user);
        return Response.json({ ok: true }, { headers: { 'Set-Cookie': clearSessionCookie() } });
    } catch (err) {
        return errorResponse(err);
    }
}
