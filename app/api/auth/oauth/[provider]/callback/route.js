import { sessionCookie } from '../../../../../../lib/server/auth.js';
import { checkRateLimit } from '../../../../../../lib/server/http.js';
import { backToApp, clearStateCookie, finishOAuth } from '../../../../../../lib/server/oauth.js';

export const dynamic = 'force-dynamic';

/** Paso 2: el proveedor vuelve aquí con un código; se abre la sesión y se vuelve a la app. */
export async function GET(request, { params }) {
    const { provider } = await params;
    try {
        checkRateLimit(request, { bucket: 'oauth-ip', max: 60, windowMs: 900_000 });
        const { user, created } = await finishOAuth(request, provider);
        return backToApp(request, { auth: created ? 'created' : 'ok', via: provider }, [sessionCookie(user), clearStateCookie()]);
    } catch (err) {
        return backToApp(request, { auth_error: err.message || 'No se pudo iniciar sesión.' }, [clearStateCookie()]);
    }
}
