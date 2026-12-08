'use client';
// Almacén persistente en localStorage con suscripción para React
// (useSyncExternalStore). Los datos solo salen del dispositivo si el usuario
// usa las funciones de IA (que envían solo lo necesario), exporta una copia o
// inicia sesión para sincronizar (lib/sync-client.js).

import { useSyncExternalStore } from 'react';
import { initialState, migrate } from './state.js';
import { stampChanges } from './sync-merge.js';

const KEY = 'nutrifit-data-v1';
let state = null;
let loadError = null;
let saveError = null;
const listeners = new Set();
const localChangeListeners = new Set();

function load() {
    if (state) return state;
    if (typeof window === 'undefined') return null;
    try {
        const raw = window.localStorage.getItem(KEY);
        state = raw ? migrate(JSON.parse(raw)) : initialState();
    } catch (e) {
        // Datos corruptos: se conservan en una clave de respaldo y se arranca limpio.
        loadError = e;
        try {
            const raw = window.localStorage.getItem(KEY);
            if (raw) window.localStorage.setItem(`${KEY}-corrupt-${Date.now()}`, raw);
        } catch {
            /* ignore */
        }
        state = initialState();
    }
    return state;
}

function persist() {
    try {
        window.localStorage.setItem(KEY, JSON.stringify(state));
        saveError = null;
    } catch (e) {
        saveError = e;
    }
}

function emit() {
    for (const l of listeners) l();
}

function emitLocalChange() {
    for (const l of localChangeListeners) l();
}

/** Avisa solo de cambios hechos en este dispositivo (no de los que llegan sincronizados). */
export function onLocalChange(cb) {
    localChangeListeners.add(cb);
    return () => localChangeListeners.delete(cb);
}

export function getState() {
    return load();
}

/** Aplica una transformación pura (state => newState). Propaga errores de validación. */
export function update(fn) {
    const current = load();
    const next = fn(current);
    if (next === current) return current;
    state = stampChanges(current, next);
    persist();
    emit();
    emitLocalChange();
    if (saveError) {
        const err = new Error('No se pudo guardar en este dispositivo (¿almacenamiento lleno o modo privado?).');
        err.cause = saveError;
        throw err;
    }
    return state;
}

/** Sustituye los datos (importar una copia). Lo que desaparece queda marcado como borrado. */
export function replaceState(next) {
    const current = load();
    state = stampChanges(current, { ...migrate(next), clock: current.clock });
    persist();
    emit();
    emitLocalChange();
}

/** Borra todos los datos. Con la sesión iniciada, el borrado también se sincroniza. */
export function resetState() {
    const current = load();
    state = stampChanges(current, { ...initialState(), clock: current.clock });
    persist();
    emit();
    emitLocalChange();
}

/** Aplica datos que llegan de la nube, sin volver a marcarlos como cambios locales. */
export function applyRemoteState(next) {
    state = migrate(next);
    persist();
    emit();
}

/** Vacía este dispositivo sin propagar nada (al cerrar sesión y borrar los datos locales). */
export function clearLocalState() {
    state = initialState();
    persist();
    emit();
}

export function getLoadError() {
    return loadError;
}

function subscribe(cb) {
    listeners.add(cb);
    const onStorage = (e) => {
        if (e.key !== KEY) return;
        try {
            state = e.newValue ? migrate(JSON.parse(e.newValue)) : initialState();
            emit();
        } catch {
            /* otra pestaña escribió algo inválido: se ignora */
        }
    };
    window.addEventListener('storage', onStorage);
    return () => {
        listeners.delete(cb);
        window.removeEventListener('storage', onStorage);
    };
}

/** Estado actual; `null` durante el renderizado en servidor y la hidratación inicial. */
export function useAppState() {
    return useSyncExternalStore(subscribe, load, () => null);
}
