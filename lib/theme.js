'use client';
// Tema claro / oscuro / automático (según el sistema). Se guarda en este dispositivo
// y se aplica con <html data-theme="light|dark">. THEME_BOOT se ejecuta antes de pintar
// la página para que no haya un destello del tema equivocado.

import { useEffect, useState } from 'react';
import { THEME_KEY as KEY } from './theme-boot.js';
export const THEMES = ['system', 'light', 'dark'];
const COLORS = { light: '#f2f2f7', dark: '#000000' };


export function getThemePref() {
    try {
        const v = localStorage.getItem(KEY);
        return THEMES.includes(v) ? v : 'system';
    } catch {
        return 'system';
    }
}

const systemDark = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;

export function resolveTheme(pref, isSystemDark) {
    return pref === 'dark' || (pref === 'system' && isSystemDark) ? 'dark' : 'light';
}

export function applyTheme(pref = getThemePref()) {
    const theme = resolveTheme(pref, systemDark());
    const root = document.documentElement;
    root.dataset.theme = theme;
    // Color de la barra del navegador / estado del iPhone. Las etiquetas las crea Next.js:
    // solo se cambia su contenido (quitarlas rompería la navegación).
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', COLORS[theme]));
    return theme;
}

export function setThemePref(pref) {
    try {
        if (pref === 'system') localStorage.removeItem(KEY);
        else localStorage.setItem(KEY, pref);
    } catch {
        /* almacenamiento no disponible */
    }
    applyTheme(pref);
    window.dispatchEvent(new Event('nf-theme'));
}

/** [preferencia, cambiar] y mantiene el tema al día si cambia el modo del sistema. */
export function useTheme() {
    const [pref, setPref] = useState('system');
    useEffect(() => {
        const sync = () => setPref(getThemePref());
        sync();
        applyTheme();
        const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
        const onSystem = () => getThemePref() === 'system' && applyTheme('system');
        mq?.addEventListener?.('change', onSystem);
        window.addEventListener('nf-theme', sync);
        window.addEventListener('storage', sync);
        return () => {
            mq?.removeEventListener?.('change', onSystem);
            window.removeEventListener('nf-theme', sync);
            window.removeEventListener('storage', sync);
        };
    }, []);
    return [pref, setThemePref];
}
