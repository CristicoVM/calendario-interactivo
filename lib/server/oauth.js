// Inicio de sesión con cuentas externas (Google, Microsoft, GitHub, Facebook).
//
// Flujo "authorization code" con client secret en el servidor (+ PKCE donde el
// proveedor lo admite). El estado y el verificador viajan en una cookie httpOnly
// firmada que dura 10 minutos. Cada proveedor solo aparece si sus variables de
// entorno están definidas: <PROVEEDOR>_CLIENT_ID y <PROVEEDOR>_CLIENT_SECRET.
//
// Una cuenta externa se vincula a la cuenta de la app con el mismo email, pero solo
// si el proveedor garantiza que ese email está verificado.

import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { HttpError } from './http.js';
import { accountsStatus, authSecret, cookieAttrs, findOrCreateOAuthUser } from './auth.js';

export const OAUTH_COOKIE = 'nf_oauth';
const STATE_MINUTES = 10;

const PROVIDERS = {
    google: {
        name: 'Google',
        env: 'GOOGLE',
        authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
        token: 'https://oauth2.googleapis.com/token',
        userinfo: 'https://openidconnect.googleapis.com/v1/userinfo',
        scope: 'openid email profile',
        pkce: true,
        extra: { prompt: 'select_account' },
        async profile(token, base) {
            const u = await getJson(base.userinfo, token);
            return { id: u.sub, email: u.email, verified: u.email_verified === true || u.email_verified === 'true' };
        }
    },
    microsoft: {
        name: 'Microsoft',
        env: 'MICROSOFT',
        // Cuentas personales (Outlook, Hotmail, Live): el email es el propio inicio de sesión, ya verificado.
        authorize: 'https://login.microsoftonline.com/consumers/oauth2/v2.0/authorize',
        token: 'https://login.microsoftonline.com/consumers/oauth2/v2.0/token',
        userinfo: 'https://graph.microsoft.com/oidc/userinfo',
        scope: 'openid email profile',
        pkce: true,
        extra: { prompt: 'select_account' },
        async profile(token, base) {
            const u = await getJson(base.userinfo, token);
            return { id: u.sub, email: u.email, verified: Boolean(u.email) };
        }
    },
    github: {
        name: 'GitHub',
        env: 'GITHUB',
        authorize: 'https://github.com/login/oauth/authorize',
        token: 'https://github.com/login/oauth/access_token',
        userinfo: 'https://api.github.com/user',
        emails: 'https://api.github.com/user/emails',
        scope: 'read:user user:email',
        pkce: false,
        async profile(token, base) {
            const u = await getJson(base.userinfo, token);
            const emails = await getJson(base.emails, token);
            const primary = Array.isArray(emails) ? emails.find((e) => e.primary && e.verified) : null;
            return { id: String(u.id), email: primary?.email ?? null, verified: Boolean(primary) };
        }
    },
    facebook: {
        name: 'Facebook',
        env: 'FACEBOOK',
        authorize: 'https://www.facebook.com/v19.0/dialog/oauth',
        token: 'https://graph.facebook.com/v19.0/oauth/access_token',
        userinfo: 'https://graph.facebook.com/me?fields=id,email',
        scope: 'email',
        pkce: false,
        async profile(token, base) {
            const u = await getJson(base.userinfo, token);
            // Facebook solo devuelve emails confirmados.
            return { id: String(u.id), email: u.email ?? null, verified: Boolean(u.email) };
        }
    }
};

export const PROVIDER_IDS = Object.keys(PROVIDERS);

function credentials(id) {
    const p = PROVIDERS[id];
    if (!p) return null;
    const clientId = process.env[`${p.env}_CLIENT_ID`];
    const clientSecret = process.env[`${p.env}_CLIENT_SECRET`];
    return clientId && clientSecret ? { clientId, clientSecret } : null;
}

/** URLs del proveedor. En pruebas, OAUTH_MOCK_URL las redirige a un servidor falso. */
function endpoints(id) {
    const p = PROVIDERS[id];
    const mock = process.env.OAUTH_MOCK_URL;
    if (!mock) return p;
    const base = `${mock.replace(/\/$/, '')}/${id}`;
    return { ...p, authorize: `${base}/authorize`, token: `${base}/token`, userinfo: `${base}/userinfo`, emails: `${base}/emails` };
}

/** Proveedores disponibles en este servidor: [{ id, name }]. */
export function oauthProviders() {
    if (!accountsStatus().configured) return [];
    return PROVIDER_IDS.filter((id) => credentials(id)).map((id) => ({ id, name: PROVIDERS[id].name }));
}

export function providerName(id) {
    return PROVIDERS[id]?.name ?? id;
}

function requireProvider(id) {
    if (!PROVIDERS[id]) throw new HttpError('Proveedor de inicio de sesión desconocido.', 404);
    if (!accountsStatus().configured) throw new HttpError('Las cuentas no están configuradas en el servidor.', 503);
    const creds = credentials(id);
    if (!creds) throw new HttpError(`El inicio de sesión con ${PROVIDERS[id].name} no está configurado en el servidor.`, 503);
    return creds;
}

/** Dirección pública de la app (para la URL de retorno que se registra en el proveedor). */
export function publicOrigin(request) {
    const configured = process.env.PUBLIC_URL || process.env.URL;
    if (configured && process.env.NODE_ENV === 'production' && !process.env.OAUTH_MOCK_URL) return configured.replace(/\/$/, '');
    return new URL(request.url).origin;
}

export const callbackUrl = (request, id) => `${publicOrigin(request)}/api/auth/oauth/${id}/callback`;

/** Respuesta que devuelve al usuario a la app con un aviso en la URL. */
export function backToApp(request, query, cookies = []) {
    const target = new URL('/', request.url);
    for (const [k, v] of Object.entries(query)) target.searchParams.set(k, v);
    const headers = new Headers({ Location: `${target.pathname}${target.search}`, 'Cache-Control': 'no-store' });
    for (const c of cookies) headers.append('Set-Cookie', c);
    return new Response(null, { status: 303, headers });
}

// ——— Cookie de estado firmada ———

const sign = (payload) => createHmac('sha256', authSecret()).update(`oauth:${payload}`).digest('base64url');

export function createStateCookie(data, now = Date.now()) {
    const payload = Buffer.from(JSON.stringify({ ...data, exp: now + STATE_MINUTES * 60_000 })).toString('base64url');
    return `${OAUTH_COOKIE}=${payload}.${sign(payload)}; ${cookieAttrs(STATE_MINUTES * 60).replace('Path=/', 'Path=/api/auth/oauth')}`;
}

export const clearStateCookie = () => `${OAUTH_COOKIE}=; ${cookieAttrs(0).replace('Path=/', 'Path=/api/auth/oauth')}`;

export function parseStateCookie(value, now = Date.now()) {
    if (!value || !authSecret()) return null;
    const [payload, sig] = value.split('.');
    if (!payload || !sig) return null;
    const a = Buffer.from(sign(payload));
    const b = Buffer.from(sig);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    try {
        const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
        return data.exp > now ? data : null;
    } catch {
        return null;
    }
}

export function readCookie(request, name) {
    for (const part of (request.headers.get('cookie') || '').split(';')) {
        const [k, ...v] = part.trim().split('=');
        if (k === name) return decodeURIComponent(v.join('='));
    }
    return null;
}

// ——— Paso 1: enviar al usuario al proveedor ———

export function startOAuth(request, id) {
    const { clientId } = requireProvider(id);
    const p = endpoints(id);
    const state = randomBytes(24).toString('base64url');
    const verifier = p.pkce ? randomBytes(32).toString('base64url') : null;
    const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: callbackUrl(request, id),
        response_type: 'code',
        scope: p.scope,
        state,
        ...(p.extra ?? {})
    });
    if (verifier) {
        params.set('code_challenge', createHash('sha256').update(verifier).digest('base64url'));
        params.set('code_challenge_method', 'S256');
    }
    return { url: `${p.authorize}?${params}`, cookie: createStateCookie({ p: id, s: state, v: verifier }) };
}

// ——— Paso 2: el proveedor vuelve con un código ———

export async function finishOAuth(request, id) {
    const creds = requireProvider(id);
    const url = new URL(request.url);
    if (url.searchParams.get('error')) {
        throw new HttpError(`Has cancelado el inicio de sesión con ${PROVIDERS[id].name}.`, 400);
    }
    const saved = parseStateCookie(readCookie(request, OAUTH_COOKIE));
    const state = url.searchParams.get('state');
    const code = url.searchParams.get('code');
    if (!saved || saved.p !== id || !state || !safeEqual(saved.s, state)) {
        throw new HttpError('El inicio de sesión ha caducado o no es válido. Inténtalo de nuevo.', 400);
    }
    if (!code) throw new HttpError('El proveedor no devolvió ningún código.', 400);

    const p = endpoints(id);
    const body = new URLSearchParams({
        client_id: creds.clientId,
        client_secret: creds.clientSecret,
        code,
        grant_type: 'authorization_code',
        redirect_uri: callbackUrl(request, id)
    });
    if (saved.v) body.set('code_verifier', saved.v);
    const res = await fetchWithTimeout(p.token, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
        body
    });
    const tok = await res.json().catch(() => ({}));
    if (!res.ok || !tok.access_token) {
        throw new HttpError(`${PROVIDERS[id].name} rechazó el inicio de sesión. Inténtalo de nuevo.`, 502);
    }
    const profile = await PROVIDERS[id].profile(tok.access_token, p);
    if (!profile.id) throw new HttpError(`No se pudo leer tu cuenta de ${PROVIDERS[id].name}.`, 502);
    return findOrCreateOAuthUser(id, profile, PROVIDERS[id].name);
}

function safeEqual(a, b) {
    const x = Buffer.from(String(a));
    const y = Buffer.from(String(b));
    return x.length === y.length && timingSafeEqual(x, y);
}

async function fetchWithTimeout(url, init = {}) {
    try {
        return await fetch(url, { ...init, signal: AbortSignal.timeout(10_000) });
    } catch {
        throw new HttpError('No se pudo contactar con el proveedor. Revisa la conexión e inténtalo de nuevo.', 502);
    }
}

async function getJson(url, token) {
    const res = await fetchWithTimeout(url, {
        headers: { authorization: `Bearer ${token}`, accept: 'application/json', 'user-agent': 'NutriFit' }
    });
    if (!res.ok) throw new HttpError('No se pudo leer tu cuenta del proveedor.', 502);
    return res.json();
}
