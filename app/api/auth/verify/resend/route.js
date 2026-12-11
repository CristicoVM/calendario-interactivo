import { createUserToken, requireUser } from '../../../../../lib/server/auth.js';
import { checkRateLimit, checkSameOrigin, errorResponse } from '../../../../../lib/server/http.js';
import { sendMail, verifyEmailMail } from '../../../../../lib/server/mail.js';
import { publicOrigin } from '../../../../../lib/server/oauth.js';

export const dynamic = 'force-dynamic';

export async function POST(request) {
    try {
        checkSameOrigin(request);
        const user = await requireUser(request);
        if (user.emailVerified) return Response.json({ ok: true, already: true });
        checkRateLimit(request, { bucket: 'verify-resend', key: user.id, max: 3, windowMs: 3600_000, message: 'Ya te hemos enviado varios correos. Revisa tu bandeja (y la carpeta de spam) o espera una hora.' });
        const token = await createUserToken('verify', user);
        await sendMail(verifyEmailMail(user.email, `${publicOrigin(request)}/#verify=${token}`));
        return Response.json({ ok: true });
    } catch (err) {
        return errorResponse(err);
    }
}
