'use client';
// Almacén persistente en localStorage con suscripción para React
// (useSyncExternalStore). Los datos nunca salen del dispositivo salvo que el
// usuario use las funciones de IA (que envían solo lo necesario) o exporte una copia.

import { useSyncExternalStore } from 'react';
import { initialState, migrate } from './state.js';

const KEY = 'nutrifit-data-v1';
let state = null;
let loadError = null;
let saveError = null;
const listeners = new Set();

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

export function getState() {
    return load();
}

/** Aplica una transformación pura (state => newState). Propaga errores de validación. */
export function update(fn) {
    const current = load();
    const next = fn(current);
    if (next === current) return current;
    state = next;
    persist();
    emit();
    if (saveError) {
        const err = new Error('No se pudo guardar en este dispositivo (¿almacenamiento lleno o modo privado?).');
        err.cause = saveError;
        throw err;
    }
    return state;
}

export function replaceState(next) {
    state = migrate(next);
    persist();
    emit();
}

export function resetState() {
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
