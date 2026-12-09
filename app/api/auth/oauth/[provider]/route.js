import { checkRateLimit } from '../../../../../lib/server/http.js';
import { backToApp, startOAuth } from '../../../../../lib/server/oauth.js';

export const dynamic = 'force-dynamic';

/** Paso 1: redirige a la pantalla de inicio de sesión del proveedor. */
export async function GET(request, { params }) {
    const { provider } = await params;
    try {
        checkRateLimit(request, { bucket: 'oauth-ip', max: 60, windowMs: 900_000 });
        const { url, cookie } = startOAuth(request, provider);
        return new Response(null, { status: 302, headers: { Location: url, 'Set-Cookie': cookie, 'Cache-Control': 'no-store' } });
    } catch (err) {
        return backToApp(request, { auth_error: err.message || 'No se pudo iniciar sesión.' });
    }
}
