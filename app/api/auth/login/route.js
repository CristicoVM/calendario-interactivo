import { authenticate, normalizeEmail, publicUser, sessionCookie } from '../../../../lib/server/auth.js';
import { checkRateLimit, checkSameOrigin, errorResponse, HttpError, readJson } from '../../../../lib/server/http.js';

export const dynamic = 'force-dynamic';

const TOO_MANY = 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.';

export async function POST(request) {
    try {
        checkSameOrigin(request);
        const { email, password } = await readJson(request, 10_000);
        if (typeof email !== 'string' || typeof password !== 'string') throw new HttpError('Introduce tu email y tu contraseña.', 400);
        checkRateLimit(request, { bucket: 'login-ip', max: Number(process.env.LOGIN_LIMIT_PER_IP || 30), windowMs: 900_000, message: TOO_MANY });
        checkRateLimit(request, { bucket: 'login-email', key: normalizeEmail(email), max: 10, windowMs: 900_000, message: TOO_MANY });
        const user = await authenticate(email, password);
        if (!user) throw new HttpError('Email o contraseña incorrectos.', 401);
        return Response.json({ user: publicUser(user) }, { headers: { 'Set-Cookie': sessionCookie(user) } });
    } catch (err) {
        return errorResponse(err);
    }
}
