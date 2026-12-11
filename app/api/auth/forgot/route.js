import { createUserToken, findUserByEmail, normalizeEmail } from '../../../../lib/server/auth.js';
import { checkRateLimit, checkSameOrigin, errorResponse, HttpError, readJson } from '../../../../lib/server/http.js';
import { isMailConfigured, resetPasswordMail, sendMail } from '../../../../lib/server/mail.js';
import { publicOrigin } from '../../../../lib/server/oauth.js';

export const dynamic = 'force-dynamic';

// Siempre responde lo mismo, exista o no la cuenta (no revela qué emails están registrados).
export async function POST(request) {
    try {
        checkSameOrigin(request);
        if (!isMailConfigured()) throw new HttpError('La recuperación por correo no está activada en este servidor.', 503);
        checkRateLimit(request, { bucket: 'forgot', max: Number(process.env.FORGOT_LIMIT_PER_IP || 10), windowMs: 3600_000 });
        const { email } = await readJson(request, 2_000);
        const e = normalizeEmail(email);
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) throw new HttpError('Introduce un email válido.', 400);
        checkRateLimit(request, { bucket: 'forgot-email', key: e, max: 3, windowMs: 3600_000, message: 'Ya te hemos enviado varios correos. Revisa tu bandeja (y la carpeta de spam) o espera una hora.' });
        const user = await findUserByEmail(e);
        if (user) {
            const token = await createUserToken('reset', user);
            await sendMail(resetPasswordMail(user.email, `${publicOrigin(request)}/#reset=${token}`));
        }
        return Response.json({ ok: true });
    } catch (err) {
        return errorResponse(err);
    }
}
