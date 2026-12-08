import { beforeEach, describe, expect, it } from 'vitest';
import { addMeal, deleteMeal, initialState, setProfile, setWater, setWeight, updateMeal, updateSettings } from '../../lib/state.js';
import { contentHash, mergeStates, pruneClock, stampAll, stampChanges } from '../../lib/sync-merge.js';
import { createMemoryStorage, setStorageForTests } from '../../lib/server/storage.js';
import {
    createSessionToken,
    hashPassword,
    parseSessionToken,
    validateCredentials,
    verifyPassword
} from '../../lib/server/auth.js';
import * as registerRoute from '../../app/api/auth/register/route.js';
import * as loginRoute from '../../app/api/auth/login/route.js';
import * as logoutRoute from '../../app/api/auth/logout/route.js';
import * as meRoute from '../../app/api/auth/me/route.js';
import * as passwordRoute from '../../app/api/auth/password/route.js';
import * as accountRoute from '../../app/api/auth/account/route.js';
import * as syncRoute from '../../app/api/sync/route.js';

const meal = (id, name = 'Arroz', grams = 100) => ({
    id,
    date: '2026-12-01',
    mealType: 'lunch',
    name,
    grams,
    per100: { kcal: 130, protein: 2.7, carbs: 28, fat: 0.3, fiber: 0.4 },
    createdAt: '2026-12-01T12:00:00.000Z'
});

// Aplica una transformación local como lo hace el almacén (con marca de tiempo).
const local = (state, fn, t) => stampChanges(state, fn(state), t);

describe('stampChanges', () => {
    it('marca altas, ediciones y borrados con su clave', () => {
        let s = initialState();
        s = local(s, (x) => addMeal(x, meal('a')), 100);
        expect(s.clock['meal:a']).toEqual({ t: 100 });
        s = local(s, (x) => updateMeal(x, 'a', { grams: 200 }), 200);
        expect(s.clock['meal:a']).toEqual({ t: 200 });
        s = local(s, (x) => deleteMeal(x, 'a'), 300);
        expect(s.clock['meal:a']).toEqual({ t: 300, del: true });
    });

    it('no marca elementos que no cambiaron', () => {
        let s = local(initialState(), (x) => addMeal(addMeal(x, meal('a')), meal('b')), 100);
        s = local(s, (x) => updateMeal(x, 'b', { grams: 50 }), 200);
        expect(s.clock['meal:a'].t).toBe(100);
        expect(s.clock['meal:b'].t).toBe(200);
    });

    it('marca pesos y agua por fecha, y perfil y ajustes como bloques', () => {
        let s = initialState();
        s = local(s, (x) => setWeight(x, '2026-12-01', 80), 10);
        s = local(s, (x) => setWater(x, '2026-12-01', 500), 20);
        s = local(s, (x) => updateSettings(x, { addExerciseCalories: true }), 30);
        expect(s.clock['weight:2026-12-01'].t).toBe(10);
        expect(s.clock['water:2026-12-01'].t).toBe(20);
        expect(s.clock.settings.t).toBe(30);
        s = local(s, (x) => setWater(x, '2026-12-01', 0), 40);
        expect(s.clock['water:2026-12-01']).toEqual({ t: 40, del: true });
    });
});

describe('mergeStates', () => {
    const base = () => local(initialState(), (x) => addMeal(x, meal('a')), 100);

    it('une altas hechas en dos dispositivos sin conexión', () => {
        const A = local(base(), (x) => addMeal(x, meal('b', 'Pan')), 200);
        const B = local(base(), (x) => addMeal(x, meal('c', 'Leche')), 210);
        const m = mergeStates(A, B);
        expect(m.meals.map((x) => x.id).sort()).toEqual(['a', 'b', 'c']);
        expect(mergeStates(B, A).meals.map((x) => x.id).sort()).toEqual(['a', 'b', 'c']);
    });

    it('la edición más reciente gana', () => {
        const A = local(base(), (x) => updateMeal(x, 'a', { grams: 150 }), 200);
        const B = local(base(), (x) => updateMeal(x, 'a', { grams: 300 }), 250);
        expect(mergeStates(A, B).meals[0].grams).toBe(300);
        expect(mergeStates(B, A).meals[0].grams).toBe(300);
    });

    it('un borrado no reaparece al fusionar con un dispositivo que aún tenía el elemento', () => {
        const A = local(base(), (x) => deleteMeal(x, 'a'), 200);
        const B = base();
        expect(mergeStates(A, B).meals).toHaveLength(0);
        expect(mergeStates(B, A).meals).toHaveLength(0);
    });

    it('una edición posterior a un borrado conserva el elemento', () => {
        const A = local(base(), (x) => deleteMeal(x, 'a'), 200);
        const B = local(base(), (x) => updateMeal(x, 'a', { grams: 400 }), 300);
        expect(mergeStates(A, B).meals[0].grams).toBe(400);
    });

    it('fusiona agua y pesos por fecha', () => {
        let A = local(initialState(), (x) => setWeight(x, '2026-12-01', 80), 100);
        let B = local(initialState(), (x) => setWeight(x, '2026-12-02', 79.5), 110);
        A = local(A, (x) => setWater(x, '2026-12-01', 750), 120);
        B = local(B, (x) => setWater(x, '2026-12-01', 1000), 130);
        const m = mergeStates(A, B);
        expect(m.weights.map((w) => w.date)).toEqual(['2026-12-01', '2026-12-02']);
        expect(m.water['2026-12-01']).toBe(1000);
    });

    it('el perfil más reciente gana y un dispositivo vacío recibe el perfil remoto', () => {
        const profile = { sex: 'male', birthDate: '1990-01-01', heightCm: 180, activity: 'moderate', goal: 'maintain' };
        const remote = local(initialState(), (x) => setProfile(x, profile, 80), 100);
        const fresh = initialState();
        expect(mergeStates(fresh, remote).profile.heightCm).toBe(180);
    });

    it('conserva datos sin marcas (anteriores a la sincronización) de ambos lados', () => {
        const A = { ...addMeal(initialState(), meal('old-a')), clock: {} };
        const B = { ...addMeal(initialState(), meal('old-b')), clock: {} };
        expect(mergeStates(A, B).meals).toHaveLength(2);
    });

    it('es idempotente', () => {
        const A = local(base(), (x) => addMeal(x, meal('b')), 200);
        const B = local(base(), (x) => deleteMeal(x, 'a'), 210);
        const m = mergeStates(A, B);
        expect(contentHash(mergeStates(m, m))).toBe(contentHash(m));
        expect(contentHash(mergeStates(m, B))).toBe(contentHash(m));
    });

    it('stampAll marca todo el contenido y pruneClock descarta borrados antiguos', () => {
        const s = stampAll(addMeal(initialState(), meal('a')), 5);
        expect(s.clock['meal:a'].t).toBe(5);
        const pruned = pruneClock({ x: { t: 0, del: true }, y: { t: 0 } }, 200 * 24 * 3600 * 1000);
        expect(pruned).toEqual({ y: { t: 0 } });
    });
});

describe('autenticación', () => {
    it('valida email y longitud de contraseña', () => {
        expect(validateCredentials('no-es-email', '12345678')).toMatch(/email/);
        expect(validateCredentials('a@b.es', '1234567')).toMatch(/8 caracteres/);
        expect(validateCredentials(' Ana@Ejemplo.ES ', 'contraseña-larga')).toBeNull();
    });

    it('hash de contraseña con sal y verificación', async () => {
        const h1 = await hashPassword('secreto-123');
        const h2 = await hashPassword('secreto-123');
        expect(h1.hash).not.toBe(h2.hash);
        expect(await verifyPassword('secreto-123', h1)).toBe(true);
        expect(await verifyPassword('secreto-124', h1)).toBe(false);
    });

    it('rechaza tokens manipulados o caducados', () => {
        setStorageForTests(createMemoryStorage());
        process.env.STORAGE_DRIVER = 'memory';
        const token = createSessionToken({ id: 'u1', sessionVersion: 1 }, 1000);
        expect(parseSessionToken(token, 2000)).toMatchObject({ uid: 'u1', sv: 1 });
        const [payload, sig] = token.split('.');
        const forged = Buffer.from(JSON.stringify({ uid: 'u2', sv: 1, exp: 9e15 })).toString('base64url');
        expect(parseSessionToken(`${forged}.${sig}`, 2000)).toBeNull();
        expect(parseSessionToken(`${payload}.x${sig.slice(1)}`, 2000)).toBeNull();
        expect(parseSessionToken(token, 1000 + 61 * 86400_000)).toBeNull();
    });
});

// ——— Rutas de la API con almacenamiento en memoria ———

const ORIGIN = 'http://localhost:3000';
let ipCounter = 0;

function req(url, { method = 'GET', body, cookie, origin = ORIGIN, ip } = {}) {
    const headers = { host: 'localhost:3000', 'x-forwarded-for': ip ?? `10.0.0.${ipCounter}` };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (cookie) headers.cookie = cookie;
    if (origin && method !== 'GET') headers.origin = origin;
    return new Request(`${ORIGIN}${url}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
}

const cookieOf = (res) => res.headers.get('set-cookie')?.split(';')[0];

describe('API de cuentas y sincronización', () => {
    beforeEach(() => {
        process.env.STORAGE_DRIVER = 'memory';
        setStorageForTests(createMemoryStorage());
        ipCounter++;
    });

    async function registered(email = 'ana@example.com', password = 'contraseña-segura') {
        const res = await registerRoute.POST(req('/api/auth/register', { method: 'POST', body: { email, password } }));
        expect(res.status).toBe(201);
        return cookieOf(res);
    }

    it('registro, sesión, inicio de sesión y duplicados', async () => {
        const cookie = await registered();
        const me = await (await meRoute.GET(req('/api/auth/me', { cookie }))).json();
        expect(me.user.email).toBe('ana@example.com');
        expect(me.accounts.configured).toBe(true);

        const dup = await registerRoute.POST(req('/api/auth/register', { method: 'POST', body: { email: 'ANA@example.com ', password: 'otra-contraseña' } }));
        expect(dup.status).toBe(409);

        const bad = await loginRoute.POST(req('/api/auth/login', { method: 'POST', body: { email: 'ana@example.com', password: 'mal-contraseña' } }));
        expect(bad.status).toBe(401);
        const ok = await loginRoute.POST(req('/api/auth/login', { method: 'POST', body: { email: 'Ana@Example.com', password: 'contraseña-segura' } }));
        expect(ok.status).toBe(200);
        expect(ok.headers.get('set-cookie')).toMatch(/HttpOnly/);

        const anon = await (await meRoute.GET(req('/api/auth/me'))).json();
        expect(anon.user).toBeNull();
    });

    it('rechaza peticiones de otro origen y cuerpos que no son JSON', async () => {
        const res = await registerRoute.POST(req('/api/auth/register', { method: 'POST', body: { email: 'x@y.es', password: '12345678' }, origin: 'https://malicioso.example' }));
        expect(res.status).toBe(403);
        const notJson = await loginRoute.POST(
            new Request(`${ORIGIN}/api/auth/login`, { method: 'POST', headers: { host: 'localhost:3000', 'content-type': 'text/plain' }, body: 'email=x' })
        );
        expect(notJson.status).toBe(415);
    });

    it('limita los intentos de inicio de sesión por email', async () => {
        await registered('limite@example.com');
        let last;
        for (let i = 0; i < 11; i++) {
            last = await loginRoute.POST(req('/api/auth/login', { method: 'POST', body: { email: 'limite@example.com', password: `mala-${i}-xxx` }, ip: `10.9.${i}.1` }));
        }
        expect(last.status).toBe(429);
    });

    it('sincroniza con control de revisiones y detecta conflictos', async () => {
        const cookie = await registered();
        const empty = await (await syncRoute.GET(req('/api/sync', { cookie }))).json();
        expect(empty).toMatchObject({ rev: 0, data: null });

        const data1 = addMeal(initialState(), meal('a'));
        const put1 = await syncRoute.PUT(req('/api/sync', { method: 'PUT', cookie, body: { baseRev: 0, data: data1 } }));
        expect(put1.status).toBe(200);
        expect((await put1.json()).rev).toBe(1);

        // Otro dispositivo que aún cree estar en la revisión 0 recibe un conflicto con los datos actuales.
        const stale = await syncRoute.PUT(req('/api/sync', { method: 'PUT', cookie, body: { baseRev: 0, data: initialState() } }));
        expect(stale.status).toBe(409);
        const conflict = await stale.json();
        expect(conflict.rev).toBe(1);
        expect(conflict.data.meals[0].id).toBe('a');

        const unchanged = await (await syncRoute.GET(req('/api/sync?rev=1', { cookie }))).json();
        expect(unchanged).toEqual({ rev: 1, unchanged: true });

        const noSession = await syncRoute.GET(req('/api/sync'));
        expect(noSession.status).toBe(401);
        const invalid = await syncRoute.PUT(req('/api/sync', { method: 'PUT', cookie, body: { baseRev: 1, data: 'basura' } }));
        expect(invalid.status).toBe(400);
    });

    it('cada usuario solo ve sus datos', async () => {
        const a = await registered('a@example.com');
        const b = await registered('b@example.com');
        await syncRoute.PUT(req('/api/sync', { method: 'PUT', cookie: a, body: { baseRev: 0, data: addMeal(initialState(), meal('secreto')) } }));
        const seenByB = await (await syncRoute.GET(req('/api/sync', { cookie: b }))).json();
        expect(seenByB.data).toBeNull();
    });

    it('cambiar la contraseña y cerrar sesión en todas partes invalida las cookies anteriores', async () => {
        const oldCookie = await registered();
        const res = await passwordRoute.POST(req('/api/auth/password', { method: 'POST', cookie: oldCookie, body: { current: 'contraseña-segura', next: 'nueva-contraseña' } }));
        expect(res.status).toBe(200);
        const newCookie = cookieOf(res);
        expect((await syncRoute.GET(req('/api/sync', { cookie: oldCookie }))).status).toBe(401);
        expect((await syncRoute.GET(req('/api/sync', { cookie: newCookie }))).status).toBe(200);

        await logoutRoute.POST(req('/api/auth/logout?everywhere=1', { method: 'POST', cookie: newCookie }));
        expect((await syncRoute.GET(req('/api/sync', { cookie: newCookie }))).status).toBe(401);
    });

    it('eliminar la cuenta exige la contraseña y borra los datos', async () => {
        const cookie = await registered();
        await syncRoute.PUT(req('/api/sync', { method: 'PUT', cookie, body: { baseRev: 0, data: addMeal(initialState(), meal('a')) } }));
        const wrong = await accountRoute.DELETE(req('/api/auth/account', { method: 'DELETE', cookie, body: { password: 'incorrecta' } }));
        expect(wrong.status).toBe(400);
        const ok = await accountRoute.DELETE(req('/api/auth/account', { method: 'DELETE', cookie, body: { password: 'contraseña-segura' } }));
        expect(ok.status).toBe(200);
        expect((await syncRoute.GET(req('/api/sync', { cookie }))).status).toBe(401);
        const again = await registerRoute.POST(req('/api/auth/register', { method: 'POST', body: { email: 'ana@example.com', password: 'contraseña-segura' } }));
        expect(again.status).toBe(201);
        const fresh = await (await syncRoute.GET(req('/api/sync', { cookie: cookieOf(again) }))).json();
        expect(fresh.data).toBeNull();
    });
});

describe('huella del contenido', () => {
    it('no depende del orden de colecciones ni de claves', () => {
        const a = addMeal(addMeal(initialState(), meal('a')), meal('b'));
        const b = { ...a, meals: [...a.meals].reverse(), water: { '2026-12-02': 1, '2026-12-01': 2 } };
        const c = { ...a, water: { '2026-12-01': 2, '2026-12-02': 1 } };
        expect(contentHash(b)).toBe(contentHash(c));
        expect(contentHash(a)).not.toBe(contentHash(c));
    });

    it('fusionar un dispositivo vacío con la nube da exactamente los datos de la nube (no hay subida de vuelta)', () => {
        let remote = local(initialState(), (x) => addMeal(addMeal(x, meal('a')), meal('b')), 100);
        remote = local(remote, (x) => setWeight(x, '2026-12-01', 80), 110);
        expect(contentHash(mergeStates(initialState(), remote))).toBe(contentHash(remote));
    });
});
