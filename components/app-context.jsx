'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { isValidISODate, todayISO } from '../lib/dates.js';
import { update } from '../lib/store.js';
import { startSync } from '../lib/sync-client.js';
import { ValidationError } from '../lib/state.js';
import { useToast } from './ui.jsx';

const Ctx = createContext(null);
const DATE_KEY = 'nutrifit-selected-date';

export function AppProvider({ children }) {
    const [date, setDateState] = useState(() => todayISO());
    const [ai, setAi] = useState({ loading: true, configured: false, model: null });

    useEffect(() => {
        startSync();
    }, []);

    useEffect(() => {
        const saved = sessionStorage.getItem(DATE_KEY);
        if (saved && isValidISODate(saved)) setDateState(saved);
    }, []);

    useEffect(() => {
        let cancelled = false;
        fetch('/api/ai/status')
            .then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))))
            .then((d) => !cancelled && setAi({ loading: false, configured: Boolean(d.configured), model: d.model }))
            .catch(() => !cancelled && setAi({ loading: false, configured: false, model: null, offline: true }));
        return () => {
            cancelled = true;
        };
    }, []);

    const setDate = useCallback((d) => {
        if (!isValidISODate(d)) return;
        setDateState(d);
        sessionStorage.setItem(DATE_KEY, d);
    }, []);

    return <Ctx.Provider value={{ date, setDate, ai }}>{children}</Ctx.Provider>;
}

export function useApp() {
    return useContext(Ctx);
}

/**
 * Ejecuta una transformación del estado mostrando un aviso de éxito o el error
 * de validación. Devuelve true si se guardó.
 */
export function useCommit() {
    const toast = useToast();
    return useCallback(
        (fn, successMessage, action) => {
            try {
                update(fn);
                if (successMessage) toast(successMessage, 'good', action);
                return true;
            } catch (e) {
                toast(e instanceof ValidationError ? e.errors[0] : e.message || 'No se pudo guardar.', 'bad');
                return false;
            }
        },
        [toast]
    );
}
