import { createUser, publicUser, sessionCookie } from '../../../../lib/server/auth.js';
import { checkRateLimit, checkSameOrigin, errorResponse, readJson } from '../../../../lib/server/http.js';

export const dynamic = 'force-dynamic';

export async function POST(request) {
    try {
        checkSameOrigin(request);
        checkRateLimit(request, { bucket: 'register', max: Number(process.env.REGISTER_LIMIT_PER_HOUR || 5), windowMs: 3600_000, message: 'Demasiados registros desde esta conexión. Inténtalo más tarde.' });
        const { email, password } = await readJson(request, 10_000);
        const user = await createUser(email, password);
        return Response.json({ user: publicUser(user) }, { status: 201, headers: { 'Set-Cookie': sessionCookie(user) } });
    } catch (err) {
        return errorResponse(err);
    }
}
