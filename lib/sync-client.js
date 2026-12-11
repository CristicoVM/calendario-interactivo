'use client';
// Sincronización con la cuenta del usuario.
//
// La app sigue funcionando sin conexión: los datos viven en este dispositivo y,
// con la sesión iniciada, se suben al servidor poco después de cada cambio y se
// descargan al abrir la app, al volver a ella y cada minuto. Los cambios de
// varios dispositivos se fusionan elemento a elemento (lib/sync-merge.js).

import { useSyncExternalStore } from 'react';
import { applyRemoteState, clearLocalState, getState, onLocalChange } from './store.js';
import { contentHash, mergeStates } from './sync-merge.js';

const META_KEY = 'nutrifit-sync-v1';
const PUSH_DELAY_MS = 1500;
const POLL_MS = 60_000;
const MAX_CONFLICT_RETRIES = 5;

const listeners = new Set();
let meta = null; // { user, rev, syncedHash, lastSyncAt }
let status = { phase: 'idle', accounts: null, error: null }; // phase: idle | syncing | offline | error | expired
let snapshot = null;
let running = null;
let again = false;
let pushTimer = null;
let started = false;

function loadMeta() {
    if (meta) return meta;
    try {
        meta = JSON.parse(localStorage.getItem(META_KEY)) || {};
    } catch {
        meta = {};
    }
    return meta;
}

function saveMeta(patch) {
    meta = { ...loadMeta(), ...patch };
    try {
        localStorage.setItem(META_KEY, JSON.stringify(meta));
    } catch {
        /* sin espacio: la sincronización sigue funcionando en memoria */
    }
    emit();
}

function setStatus(patch) {
    status = { ...status, ...patch };
    emit();
}

function emit() {
    snapshot = null;
    for (const l of listeners) l();
}

function getSnapshot() {
    if (!snapshot) {
        const m = loadMeta();
        snapshot = {
            ...status,
            user: m.user ?? null,
            lastSyncAt: m.lastSyncAt ?? null,
            pending: Boolean(m.user) && contentHash(getState()) !== m.syncedHash
        };
    }
    return snapshot;
}

const SERVER_SNAPSHOT = { phase: 'idle', accounts: null, error: null, user: null, lastSyncAt: null, pending: false };

function subscribe(cb) {
    listeners.add(cb);
    const onStorage = (e) => {
        if (e.key === META_KEY) {
            meta = null;
            emit();
        }
    };
    window.addEventListener('storage', onStorage);
    return () => {
        listeners.delete(cb);
        window.removeEventListener('storage', onStorage);
    };
}

export function useSyncStatus() {
    return useSyncExternalStore(subscribe, getSnapshot, () => SERVER_SNAPSHOT);
}

// ——— Peticiones ———

class SyncHttpError extends Error {
    constructor(message, status, body) {
        super(message);
        this.status = status;
        this.body = body;
    }
}

async function api(url, { method = 'GET', body, allowConflict = false } = {}) {
    let res;
    try {
        res = await fetch(url, {
            method,
            headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
            body: body !== undefined ? JSON.stringify(body) : undefined,
            credentials: 'same-origin',
            cache: 'no-store'
        });
    } catch {
        throw new SyncHttpError('Sin conexión con el servidor.', 0);
    }
    let json = null;
    try {
        json = await res.json();
    } catch {
        /* respuesta vacía */
    }
    if (!res.ok && !(allowConflict && res.status === 409)) throw new SyncHttpError(json?.error || `Error ${res.status}`, res.status, json);
    return { status: res.status, json };
}

// ——— Sincronización ———

/** Sincroniza ahora. Si ya hay una sincronización en curso, se repite al terminar. */
export function syncNow() {
    if (!loadMeta().user) return Promise.resolve();
    if (running) {
        again = true;
        return running;
    }
    running = (async () => {
        try {
            do {
                again = false;
                await syncOnce();
            } while (again);
        } finally {
            running = null;
        }
    })();
    return running;
}

async function syncOnce() {
    setStatus({ phase: 'syncing', error: null });
    try {
        const m = loadMeta();
        const { json } = await api(`/api/sync?rev=${m.rev ?? 0}`);
        let rev = json.rev;
        let remote = json.unchanged ? null : json.data;

        for (let attempt = 0; attempt <= MAX_CONFLICT_RETRIES; attempt++) {
            // Fusión síncrona con el estado local más reciente (no hay await entre leer y aplicar).
            const local = getState();
            const merged = remote ? mergeStates(local, remote) : local;
            const mergedHash = contentHash(merged);
            if (mergedHash !== contentHash(local)) applyRemoteState(merged);
            const finalHash = contentHash(getState());

            const needsPush = remote ? finalHash !== contentHash(remote) : finalHash !== loadMeta().syncedHash;
            if (!needsPush) {
                saveMeta({ rev, syncedHash: finalHash, lastSyncAt: new Date().toISOString() });
                break;
            }
            const toSend = getState();
            const sentHash = contentHash(toSend);
            const put = await api('/api/sync', { method: 'PUT', body: { baseRev: rev, data: toSend }, allowConflict: true });
            if (put.status === 409) {
                rev = put.json.rev;
                remote = put.json.data;
                continue;
            }
            saveMeta({ rev: put.json.rev, syncedHash: sentHash, lastSyncAt: new Date().toISOString() });
            break;
        }
        setStatus({ phase: 'idle', error: null });
    } catch (e) {
        if (e.status === 401) {
            setStatus({ phase: 'expired', error: 'Tu sesión ha caducado. Vuelve a iniciar sesión para seguir sincronizando.' });
        } else if (e.status === 0) {
            setStatus({ phase: 'offline', error: null });
        } else {
            setStatus({ phase: 'error', error: e.message });
        }
    }
}

function schedulePush() {
    if (!loadMeta().user) return;
    emit();
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => syncNow(), PUSH_DELAY_MS);
}

/** Arranca la sincronización (una vez por carga de la página). */
export function startSync() {
    if (started || typeof window === 'undefined') return;
    started = true;
    onLocalChange(schedulePush);

    let lastFocusSync = 0;
    const onFocus = () => {
        if (document.visibilityState !== 'visible') return;
        if (Date.now() - lastFocusSync < 10_000) return;
        lastFocusSync = Date.now();
        syncNow();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    window.addEventListener('online', () => syncNow());
    setInterval(() => {
        if (document.visibilityState === 'visible') syncNow();
    }, POLL_MS);

    refreshSession();
}

/** Consulta el servidor: si las cuentas están disponibles y si la sesión sigue activa. */
export async function refreshSession() {
    try {
        const { json } = await api('/api/auth/me');
        setStatus({ accounts: json.accounts });
        const m = loadMeta();
        if (json.user) {
            if (m.user?.id && m.user.id !== json.user.id) {
                // Otra cuenta en este navegador: se empieza de cero la sincronización.
                saveMeta({ user: json.user, rev: 0, syncedHash: null });
            } else {
                saveMeta({ user: json.user });
            }
            syncNow();
        } else if (m.user) {
            setStatus({ phase: 'expired', error: 'Tu sesión ha caducado. Vuelve a iniciar sesión para seguir sincronizando.' });
        }
    } catch {
        setStatus({ accounts: status.accounts ?? { configured: false, reason: null }, phase: loadMeta().user ? 'offline' : 'idle' });
    }
}

// ——— Acciones de cuenta ———

async function enter(url, email, password, body = { email, password }) {
    const { json } = await api(url, { method: 'POST', body });
    const m = loadMeta();
    const sameUser = m.user?.id === json.user.id;
    saveMeta({ user: json.user, rev: sameUser ? (m.rev ?? 0) : 0, syncedHash: sameUser ? m.syncedHash : null });
    setStatus({ phase: 'idle', error: null });
    await syncNow();
    return json.user;
}

export const register = (email, password) => enter('/api/auth/register', email, password);
export const login = (email, password) => enter('/api/auth/login', email, password);

/** Pide el correo para restablecer la contraseña (responde igual exista o no la cuenta). */
export async function requestPasswordReset(email) {
    await api('/api/auth/forgot', { method: 'POST', body: { email } });
}

/** Nueva contraseña con el enlace del correo; deja la sesión iniciada y sincroniza. */
export const resetPasswordWithToken = (token, password) => enter('/api/auth/reset', null, null, { token, password });

/** Confirma el email con el enlace del correo. */
export async function verifyEmail(token) {
    const { json } = await api('/api/auth/verify', { method: 'POST', body: { token } });
    if (loadMeta().user?.id === json.user.id) saveMeta({ user: json.user });
    return json.user;
}

export async function resendVerification() {
    await api('/api/auth/verify/resend', { method: 'POST' });
}

export async function logout({ clearDevice = false, everywhere = false } = {}) {
    if (!clearDevice && getSnapshot().pending) await syncNow();
    await api(`/api/auth/logout${everywhere ? '?everywhere=1' : ''}`, { method: 'POST' }).catch(() => {});
    clearTimeout(pushTimer);
    saveMeta({ user: null, rev: 0, syncedHash: null, lastSyncAt: null });
    setStatus({ phase: 'idle', error: null });
    if (clearDevice) clearLocalState();
}

export async function changePassword(current, next) {
    const { json } = await api('/api/auth/password', { method: 'POST', body: { current, next } });
    saveMeta({ user: json.user });
}

/** `confirm` es la contraseña, o el email si la cuenta se creó con Google/Microsoft/… */
export async function deleteAccount(confirm) {
    await api('/api/auth/account', { method: 'DELETE', body: { password: confirm, confirmEmail: confirm } });
    clearTimeout(pushTimer);
    saveMeta({ user: null, rev: 0, syncedHash: null, lastSyncAt: null });
    setStatus({ phase: 'idle', error: null });
}
