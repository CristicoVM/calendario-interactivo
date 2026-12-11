import { createUser, createUserToken, publicUser, sessionCookie } from '../../../../lib/server/auth.js';
import { isMailConfigured, sendMail, verifyEmailMail } from '../../../../lib/server/mail.js';
import { publicOrigin } from '../../../../lib/server/oauth.js';
import { checkRateLimit, checkSameOrigin, errorResponse, readJson } from '../../../../lib/server/http.js';

export const dynamic = 'force-dynamic';

export async function POST(request) {
    try {
        checkSameOrigin(request);
        checkRateLimit(request, { bucket: 'register', max: Number(process.env.REGISTER_LIMIT_PER_HOUR || 5), windowMs: 3600_000, message: 'Demasiados registros desde esta conexión. Inténtalo más tarde.' });
        const { email, password } = await readJson(request, 10_000);
        const user = await createUser(email, password);
        // Correo para confirmar el email (si falla, se puede reenviar desde Ajustes).
        if (isMailConfigured()) {
            try {
                const token = await createUserToken('verify', user);
                await sendMail(verifyEmailMail(user.email, `${publicOrigin(request)}/#verify=${token}`));
            } catch {
                /* ya registrado en el log */
            }
        }
        return Response.json({ user: publicUser(user) }, { status: 201, headers: { 'Set-Cookie': sessionCookie(user) } });
    } catch (err) {
        return errorResponse(err);
    }
}
