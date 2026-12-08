// Cuentas de usuario: email + contraseña.
//
// - Contraseñas con scrypt (sal aleatoria por usuario) y comparación en tiempo constante.
// - Sesión en una cookie httpOnly firmada con HMAC-SHA256 (AUTH_SECRET). La firma
//   incluye una "versión de sesión" del usuario: cambiar la contraseña o cerrar
//   sesión en todos los dispositivos invalida las cookies anteriores.

import { createHash, createHmac, randomBytes, randomUUID, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { HttpError } from './http.js';
import { getStorage, storageDriverName } from './storage.js';

const scrypt = promisify(scryptCb);
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };
export const SESSION_COOKIE = 'nf_session';
const SESSION_DAYS = 60;

// ——— Configuración ———

let cachedSecret = null;

/** Devuelve el secreto de firma, o null si las cuentas no están disponibles. */
export function authSecret() {
    if (cachedSecret) return cachedSecret;
    const env = process.env.AUTH_SECRET;
    if (env && env.length >= 32) return (cachedSecret = env);
    // Fuera de Netlify (desarrollo o servidor propio con almacenamiento en archivos)
    // se genera un secreto aleatorio y se guarda junto a los datos.
    if (!env && storageDriverName() === 'file') {
        const dir = path.resolve(process.env.DATA_DIR || '.data');
        const file = path.join(dir, 'auth-secret');
        try {
            cachedSecret = fs.readFileSync(file, 'utf8').trim();
        } catch {
            fs.mkdirSync(dir, { recursive: true });
            cachedSecret = randomBytes(48).toString('base64url');
            fs.writeFileSync(file, cachedSecret, { mode: 0o600 });
        }
        return cachedSecret;
    }
    if (storageDriverName() === 'memory') return (cachedSecret = randomBytes(48).toString('base64url'));
    return null;
}

export function accountsStatus() {
    const env = process.env.AUTH_SECRET;
    if (env && env.length < 32) return { configured: false, reason: 'AUTH_SECRET debe tener al menos 32 caracteres.' };
    try {
        if (!authSecret()) return { configured: false, reason: 'Falta la variable de entorno AUTH_SECRET.' };
    } catch {
        return { configured: false, reason: 'No se pudo preparar el almacenamiento de cuentas.' };
    }
    return { configured: true, storage: storageDriverName() };
}

function requireConfigured() {
    const status = accountsStatus();
    if (!status.configured) throw new HttpError(`Las cuentas no están configuradas en el servidor. ${status.reason}`, 503);
}

// ——— Validación ———

export function normalizeEmail(email) {
    return String(email ?? '').trim().toLowerCase();
}

export function validateCredentials(email, password) {
    const e = normalizeEmail(email);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) || e.length > 254) return 'Introduce un email válido.';
    if (typeof password !== 'string' || password.length < 8) return 'La contraseña debe tener al menos 8 caracteres.';
    if (password.length > 200) return 'La contraseña es demasiado larga.';
    return null;
}

// ——— Contraseñas ———

export async function hashPassword(password) {
    const salt = randomBytes(16);
    const hash = await scrypt(password.normalize('NFKC'), salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
    return { algo: 'scrypt', ...SCRYPT, salt: salt.toString('base64'), hash: hash.toString('base64') };
}

export async function verifyPassword(password, rec) {
    if (!rec || rec.algo !== 'scrypt') return false;
    const expected = Buffer.from(rec.hash, 'base64');
    const actual = await scrypt(String(password).normalize('NFKC'), Buffer.from(rec.salt, 'base64'), expected.length, {
        N: rec.N,
        r: rec.r,
        p: rec.p
    });
    return actual.length === expected.length && timingSafeEqual(actual, expected);
}

// Hash ficticio para que un email inexistente tarde lo mismo que uno real.
let dummyHash = null;
async function dummyVerify(password) {
    dummyHash ??= await hashPassword('nutrifit-dummy-password');
    await verifyPassword(password, dummyHash);
}

// ——— Usuarios ———

const emailKey = (email) => `emails/${createHash('sha256').update(normalizeEmail(email)).digest('hex')}`;
const userKey = (uid) => `users/${uid}`;
export const dataKey = (uid) => `data/${uid}`;

export async function createUser(email, password) {
    requireConfigured();
    const error = validateCredentials(email, password);
    if (error) throw new HttpError(error, 400);
    const storage = await getStorage();
    const uid = randomUUID();
    const claimed = await storage.put(emailKey(email), { uid }, { ifNew: true });
    if (!claimed.ok) throw new HttpError('Ya existe una cuenta con ese email. Inicia sesión.', 409);
    const user = {
        id: uid,
        email: normalizeEmail(email),
        password: await hashPassword(password),
        sessionVersion: 1,
        createdAt: new Date().toISOString()
    };
    await storage.put(userKey(uid), user);
    return user;
}

export async function getUser(uid) {
    const storage = await getStorage();
    return (await storage.get(userKey(uid)))?.value ?? null;
}

export async function authenticate(email, password) {
    requireConfigured();
    const storage = await getStorage();
    const ref = (await storage.get(emailKey(email)))?.value;
    const user = ref ? await getUser(ref.uid) : null;
    if (!user) {
        await dummyVerify(password);
        return null;
    }
    return (await verifyPassword(password, user.password)) ? user : null;
}

export async function changePassword(user, current, next) {
    if (!(await verifyPassword(current, user.password))) throw new HttpError('La contraseña actual no es correcta.', 400);
    const error = validateCredentials(user.email, next);
    if (error) throw new HttpError(error, 400);
    const storage = await getStorage();
    const updated = { ...user, password: await hashPassword(next), sessionVersion: (user.sessionVersion ?? 1) + 1 };
    await storage.put(userKey(user.id), updated);
    return updated;
}

/** Invalida todas las sesiones abiertas del usuario. */
export async function bumpSessionVersion(user) {
    const storage = await getStorage();
    const updated = { ...user, sessionVersion: (user.sessionVersion ?? 1) + 1 };
    await storage.put(userKey(user.id), updated);
    return updated;
}

export async function deleteUser(user) {
    const storage = await getStorage();
    await storage.delete(dataKey(user.id));
    await storage.delete(emailKey(user.email));
    await storage.delete(userKey(user.id));
}

// ——— Sesiones ———

const sign = (payload) => createHmac('sha256', authSecret()).update(payload).digest('base64url');

export function createSessionToken(user, now = Date.now()) {
    const payload = Buffer.from(
        JSON.stringify({ uid: user.id, sv: user.sessionVersion ?? 1, exp: now + SESSION_DAYS * 86400_000 })
    ).toString('base64url');
    return `${payload}.${sign(payload)}`;
}

export function parseSessionToken(token, now = Date.now()) {
    if (!token || typeof token !== 'string' || !authSecret()) return null;
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return null;
    const expected = Buffer.from(sign(payload));
    const actual = Buffer.from(sig);
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
    try {
        const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
        if (!data.uid || !(data.exp > now)) return null;
        return data;
    } catch {
        return null;
    }
}

function readCookie(request, name) {
    const header = request.headers.get('cookie') || '';
    for (const part of header.split(';')) {
        const [k, ...v] = part.trim().split('=');
        if (k === name) return decodeURIComponent(v.join('='));
    }
    return null;
}

/** Usuario de la sesión actual o null. */
export async function currentUser(request) {
    if (!accountsStatus().configured) return null;
    const session = parseSessionToken(readCookie(request, SESSION_COOKIE));
    if (!session) return null;
    const user = await getUser(session.uid);
    if (!user || (user.sessionVersion ?? 1) !== session.sv) return null;
    return user;
}

export async function requireUser(request) {
    requireConfigured();
    const user = await currentUser(request);
    if (!user) throw new HttpError('Tu sesión ha caducado. Vuelve a iniciar sesión.', 401);
    return user;
}

function cookieAttrs(maxAge) {
    const secure = process.env.NODE_ENV === 'production' && process.env.INSECURE_COOKIES !== '1' ? '; Secure' : '';
    return `Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export function sessionCookie(user) {
    return `${SESSION_COOKIE}=${createSessionToken(user)}; ${cookieAttrs(SESSION_DAYS * 86400)}`;
}

export function clearSessionCookie() {
    return `${SESSION_COOKIE}=; ${cookieAttrs(0)}`;
}

export const publicUser = (u) => ({ id: u.id, email: u.email, createdAt: u.createdAt });
