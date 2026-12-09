import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryStorage, setStorageForTests } from '../../lib/server/storage.js';
import { oauthProviders, parseStateCookie } from '../../lib/server/oauth.js';
import * as startRoute from '../../app/api/auth/oauth/[provider]/route.js';
import * as callbackRoute from '../../app/api/auth/oauth/[provider]/callback/route.js';
import * as meRoute from '../../app/api/auth/me/route.js';
import * as loginRoute from '../../app/api/auth/login/route.js';
import * as registerRoute from '../../app/api/auth/register/route.js';
import * as accountRoute from '../../app/api/auth/account/route.js';
import * as passwordRoute from '../../app/api/auth/password/route.js';

const ORIGIN = 'http://localhost:3000';
let ip = 0;
const req = (url, { method = 'GET', cookie, body } = {}) => {
    const headers = { host: 'localhost:3000', 'x-forwarded-for': `10.9.0.${ip}` };
    if (cookie) headers.cookie = cookie;
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (method !== 'GET') headers.origin = ORIGIN;
    return new Request(`${ORIGIN}${url}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
};
const msg = (res) => new URL(res.headers.get('location'), ORIGIN).searchParams.get('auth_error') ?? '';
const params = (provider) => ({ params: Promise.resolve({ provider }) });
const cookies = (res) => res.headers.getSetCookie().map((c) => c.split(';')[0]);
const cookieNamed = (res, name) => cookies(res).find((c) => c.startsWith(`${name}=`));

/** Proveedor falso: devuelve el perfil indicado para cualquier código. */
function fakeProvider(profile, { tokenOk = true } = {}) {
    const calls = [];
    vi.stubGlobal('fetch', async (url, init = {}) => {
        calls.push({ url: String(url), init });
        if (String(url).includes('token')) {
            return Response.json(tokenOk ? { access_token: 'tok' } : { error: 'invalid_grant' }, { status: tokenOk ? 200 : 400 });
        }
        if (String(url).includes('/user/emails')) return Response.json([{ email: profile.email, primary: true, verified: profile.email_verified }]);
        return Response.json(profile);
    });
    return calls;
}

/** Recorre el flujo completo y devuelve la respuesta del callback. */
async function signIn(provider) {
    const start = await startRoute.GET(req(`/api/auth/oauth/${provider}`), params(provider));
    expect(start.status).toBe(302);
    const location = new URL(start.headers.get('location'));
    const state = location.searchParams.get('state');
    const cookie = cookieNamed(start, 'nf_oauth');
    return callbackRoute.GET(req(`/api/auth/oauth/${provider}/callback?code=abc&state=${state}`, { cookie }), params(provider));
}

describe('inicio de sesión con Google, Microsoft, GitHub y Facebook', () => {
    beforeEach(() => {
        process.env.STORAGE_DRIVER = 'memory';
        setStorageForTests(createMemoryStorage());
        ip++;
        process.env.GOOGLE_CLIENT_ID = 'gid';
        process.env.GOOGLE_CLIENT_SECRET = 'gsecret';
        process.env.GITHUB_CLIENT_ID = 'hid';
        process.env.GITHUB_CLIENT_SECRET = 'hsecret';
    });
    afterEach(() => {
        vi.unstubAllGlobals();
        for (const k of ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET']) delete process.env[k];
    });

    it('solo ofrece los proveedores con credenciales', async () => {
        expect(oauthProviders().map((p) => p.id)).toEqual(['google', 'github']);
        const me = await (await meRoute.GET(req('/api/auth/me'))).json();
        expect(me.accounts.providers).toEqual([
            { id: 'google', name: 'Google' },
            { id: 'github', name: 'GitHub' }
        ]);
        const off = await startRoute.GET(req('/api/auth/oauth/facebook'), params('facebook'));
        expect(off.status).toBe(303);
        expect(msg(off)).toMatch(/Facebook no está configurado/);
    });

    it('redirige a Google con state, PKCE y la URL de retorno', async () => {
        const res = await startRoute.GET(req('/api/auth/oauth/google'), params('google'));
        const url = new URL(res.headers.get('location'));
        expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
        expect(url.searchParams.get('client_id')).toBe('gid');
        expect(url.searchParams.get('redirect_uri')).toBe(`${ORIGIN}/api/auth/oauth/google/callback`);
        expect(url.searchParams.get('code_challenge_method')).toBe('S256');
        const saved = parseStateCookie(cookieNamed(res, 'nf_oauth').slice('nf_oauth='.length));
        expect(saved).toMatchObject({ p: 'google', s: url.searchParams.get('state') });
        expect(res.headers.getSetCookie()[0]).toMatch(/HttpOnly/);
    });

    it('crea una cuenta sin contraseña y la siguiente vez entra en la misma', async () => {
        const calls = fakeProvider({ sub: 'g-1', email: 'Lu@Example.com', email_verified: true });
        const res = await signIn('google');
        expect(res.status).toBe(303);
        expect(res.headers.get('location')).toBe('/?auth=created&via=google');
        const session = cookieNamed(res, 'nf_session');
        const tokenCall = calls.find((c) => c.url.includes('token'));
        expect(String(tokenCall.init.body)).toContain('code_verifier=');
        expect(String(tokenCall.init.body)).toContain('client_secret=gsecret');

        const me = await (await meRoute.GET(req('/api/auth/me', { cookie: session }))).json();
        expect(me.user).toMatchObject({ email: 'lu@example.com', hasPassword: false, providers: ['google'] });

        const again = await signIn('google');
        expect(again.headers.get('location')).toBe('/?auth=ok&via=google');
        const me2 = await (await meRoute.GET(req('/api/auth/me', { cookie: cookieNamed(again, 'nf_session') }))).json();
        expect(me2.user.id).toBe(me.user.id);

        // Sin contraseña no se puede entrar con email + contraseña
        const login = await loginRoute.POST(req('/api/auth/login', { method: 'POST', body: { email: 'lu@example.com', password: 'cualquier-cosa' } }));
        expect(login.status).toBe(401);
        // …hasta que crea una
        const pw = await passwordRoute.POST(req('/api/auth/password', { method: 'POST', cookie: session, body: { next: 'nueva-contraseña' } }));
        expect(pw.status).toBe(200);
        expect((await pw.json()).user.hasPassword).toBe(true);
        const login2 = await loginRoute.POST(req('/api/auth/login', { method: 'POST', body: { email: 'lu@example.com', password: 'nueva-contraseña' } }));
        expect(login2.status).toBe(200);
    });

    it('vincula GitHub a la cuenta existente con el mismo email verificado', async () => {
        const reg = await registerRoute.POST(req('/api/auth/register', { method: 'POST', body: { email: 'ana@example.com', password: 'contraseña-segura' } }));
        const original = (await reg.json()).user;
        fakeProvider({ id: 77, email: 'ana@example.com', email_verified: true });
        const res = await signIn('github');
        expect(res.headers.get('location')).toBe('/?auth=ok&via=github');
        const me = await (await meRoute.GET(req('/api/auth/me', { cookie: cookieNamed(res, 'nf_session') }))).json();
        expect(me.user).toMatchObject({ id: original.id, hasPassword: true, providers: ['github'] });
    });

    it('rechaza emails sin verificar, state manipulado y tokens rechazados', async () => {
        fakeProvider({ sub: 'g-2', email: 'eve@example.com', email_verified: false });
        const unverified = await signIn('google');
        expect(msg(unverified)).toMatch(/no tiene un email verificado/);
        expect(cookieNamed(unverified, 'nf_session')).toBeUndefined();

        const start = await startRoute.GET(req('/api/auth/oauth/google'), params('google'));
        const cookie = cookieNamed(start, 'nf_oauth');
        const forged = await callbackRoute.GET(req('/api/auth/oauth/google/callback?code=abc&state=otro', { cookie }), params('google'));
        expect(msg(forged)).toMatch(/caducado o no es válido/);
        const noCookie = await callbackRoute.GET(req('/api/auth/oauth/google/callback?code=abc&state=x'), params('google'));
        expect(msg(noCookie)).toMatch(/caducado o no es válido/);

        fakeProvider({ sub: 'g-3', email: 'x@example.com', email_verified: true }, { tokenOk: false });
        const rejected = await signIn('google');
        expect(msg(rejected)).toMatch(/Google rechazó/);
    });

    it('una cuenta creada con Google se elimina confirmando el email y libera el vínculo', async () => {
        fakeProvider({ sub: 'g-9', email: 'bo@example.com', email_verified: true });
        const session = cookieNamed(await signIn('google'), 'nf_session');
        const wrong = await accountRoute.DELETE(req('/api/auth/account', { method: 'DELETE', cookie: session, body: { confirmEmail: 'otro@example.com' } }));
        expect(wrong.status).toBe(400);
        const ok = await accountRoute.DELETE(req('/api/auth/account', { method: 'DELETE', cookie: session, body: { confirmEmail: 'BO@example.com' } }));
        expect(ok.status).toBe(200);
        const fresh = await signIn('google');
        expect(fresh.headers.get('location')).toBe('/?auth=created&via=google');
    });
});
