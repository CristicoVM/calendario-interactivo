'use client';

import { useEffect, useState } from 'react';
import { useSyncStatus } from '../../lib/sync-client.js';
import { Alert, cx, useToast } from '../ui.jsx';

// Logotipos simplificados (solo para identificar el botón de cada proveedor).
const ICONS = {
    google: (
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
            <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.7Z" />
            <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24Z" />
            <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8l4-3.1Z" />
            <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9Z" />
        </svg>
    ),
    microsoft: (
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
            <path fill="#F25022" d="M1 1h10.5v10.5H1z" />
            <path fill="#7FBA00" d="M12.5 1H23v10.5H12.5z" />
            <path fill="#00A4EF" d="M1 12.5h10.5V23H1z" />
            <path fill="#FFB900" d="M12.5 12.5H23V23H12.5z" />
        </svg>
    ),
    github: (
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
            <path
                fill="currentColor"
                d="M12 .5a11.5 11.5 0 0 0-3.6 22.4c.6.1.8-.3.8-.6v-2c-3.2.7-3.9-1.5-3.9-1.5-.5-1.3-1.3-1.7-1.3-1.7-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.7 1.3 3.4 1 .1-.8.4-1.3.7-1.6-2.6-.3-5.3-1.3-5.3-5.7 0-1.3.5-2.3 1.2-3.1-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.2 1.2a11 11 0 0 1 5.8 0c2.2-1.5 3.2-1.2 3.2-1.2.6 1.6.2 2.8.1 3.1.8.8 1.2 1.9 1.2 3.1 0 4.4-2.7 5.4-5.3 5.7.4.4.8 1.1.8 2.2v3.2c0 .3.2.7.8.6A11.5 11.5 0 0 0 12 .5Z"
            />
        </svg>
    ),
    facebook: (
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
            <path fill="#1877F2" d="M24 12a12 12 0 1 0-13.9 11.9v-8.4H7.1V12h3V9.4c0-3 1.8-4.7 4.5-4.7 1.3 0 2.7.2 2.7.2v2.9h-1.5c-1.5 0-2 .9-2 1.9V12h3.4l-.5 3.5h-2.9v8.4A12 12 0 0 0 24 12Z" />
        </svg>
    )
};

/** Botones "Continuar con …" de los proveedores configurados en el servidor. */
export function SocialButtons({ className, separator = true }) {
    const sync = useSyncStatus();
    const [going, setGoing] = useState(null);
    const providers = sync.accounts?.providers ?? [];
    if (!providers.length) return null;
    return (
        <div className={cx('grid gap-2', className)}>
            {providers.map((p) => (
                <a
                    key={p.id}
                    href={`/api/auth/oauth/${p.id}`}
                    onClick={() => setGoing(p.id)}
                    aria-busy={going === p.id || undefined}
                    className={cx(
                        'inline-flex h-11 items-center justify-center gap-3 rounded-full border border-border bg-surface px-4 text-[15px] font-semibold text-fg no-underline transition hover:bg-surface-2 active:scale-[0.98]',
                        going && going !== p.id && 'pointer-events-none opacity-50'
                    )}
                >
                    {ICONS[p.id]}
                    {going === p.id ? `Abriendo ${p.name}…` : `Continuar con ${p.name}`}
                </a>
            ))}
            {separator && (
                <div className="my-1 flex items-center gap-3 text-xs text-muted" aria-hidden>
                    <span className="h-px flex-1 bg-border" />o con tu email
                    <span className="h-px flex-1 bg-border" />
                </div>
            )}
        </div>
    );
}

/** Al volver del proveedor: muestra el resultado y limpia la URL. */
export function OAuthReturnNotice() {
    const toast = useToast();
    const [error, setError] = useState(null);
    useEffect(() => {
        const url = new URL(window.location.href);
        const ok = url.searchParams.get('auth');
        const err = url.searchParams.get('auth_error');
        if (!ok && !err) return;
        if (ok) toast(ok === 'created' ? 'Cuenta creada. Tus datos ya se sincronizan.' : 'Sesión iniciada. Sincronizando tus datos…');
        if (err) setError(err);
        for (const k of ['auth', 'auth_error', 'via']) url.searchParams.delete(k);
        window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
    }, [toast]);
    if (!error) return null;
    return (
        <div className="fixed inset-x-0 top-0 z-50 mx-auto max-w-md p-3">
            <Alert tone="bad" title="No se pudo iniciar sesión">
                {error}{' '}
                <button type="button" className="font-semibold underline" onClick={() => setError(null)}>
                    Cerrar
                </button>
            </Alert>
        </div>
    );
}
