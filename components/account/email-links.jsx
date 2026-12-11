'use client';
// Enlaces de los correos: /#reset=<token> (nueva contraseña) y /#verify=<token> (confirmar email).

import { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { resetPasswordWithToken, verifyEmail } from '../../lib/sync-client.js';
import { Alert, Button, Field, Sheet, useToast } from '../ui.jsx';

export function EmailLinkHandler() {
    const toast = useToast();
    const [resetToken, setResetToken] = useState(null);
    const [verifyError, setVerifyError] = useState(null);

    useEffect(() => {
        const read = () => {
            const params = new URLSearchParams(window.location.hash.slice(1));
            const reset = params.get('reset');
            const verify = params.get('verify');
            if (!reset && !verify) return;
            // El token no se queda en la barra de direcciones ni en el historial
            window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
            if (reset) setResetToken(reset);
            if (verify) {
                verifyEmail(verify)
                    .then(() => toast('Correo confirmado. ¡Gracias!'))
                    .catch((err) => setVerifyError(err.message));
            }
        };
        read();
        // También si el enlace se abre con la app ya abierta en esta pestaña
        window.addEventListener('hashchange', read);
        return () => window.removeEventListener('hashchange', read);
    }, [toast]);

    return (
        <>
            <ResetPasswordSheet token={resetToken} onClose={() => setResetToken(null)} />
            {verifyError && (
                <div className="fixed inset-x-0 top-0 z-50 mx-auto max-w-md p-3">
                    <Alert tone="bad" title="No se pudo confirmar el correo">
                        {verifyError}{' '}
                        <button type="button" className="font-semibold underline" onClick={() => setVerifyError(null)}>
                            Cerrar
                        </button>
                    </Alert>
                </div>
            )}
        </>
    );
}

function ResetPasswordSheet({ token, onClose }) {
    const toast = useToast();
    const [password, setPassword] = useState('');
    const [repeat, setRepeat] = useState('');
    const [show, setShow] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);

    const submit = async (e) => {
        e.preventDefault();
        setError(null);
        if (password.length < 8) return setError('La contraseña debe tener al menos 8 caracteres.');
        if (password !== repeat) return setError('Las dos contraseñas no coinciden.');
        setBusy(true);
        try {
            await resetPasswordWithToken(token, password);
            toast('Contraseña cambiada. Sesión iniciada.');
            setPassword('');
            setRepeat('');
            onClose();
        } catch (err) {
            setError(err.message || 'No se pudo cambiar la contraseña.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <Sheet open={Boolean(token)} onClose={onClose} title="Nueva contraseña" size="sm">
            <form onSubmit={submit} className="grid gap-4" noValidate>
                <p className="text-sm text-muted">
                    Elige una contraseña nueva. Se cerrará la sesión en tus otros dispositivos.
                </p>
                <Field label="Nueva contraseña" id="reset-password" hint="Mínimo 8 caracteres.">
                    <div className="relative">
                        <input
                            id="reset-password"
                            type={show ? 'text' : 'password'}
                            className="input pr-12"
                            autoComplete="new-password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            data-autofocus
                        />
                        <button
                            type="button"
                            className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted hover:text-fg"
                            onClick={() => setShow((s) => !s)}
                            aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                            aria-pressed={show}
                        >
                            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                    </div>
                </Field>
                <Field label="Repite la contraseña" id="reset-repeat">
                    <input
                        id="reset-repeat"
                        type={show ? 'text' : 'password'}
                        className="input"
                        autoComplete="new-password"
                        value={repeat}
                        onChange={(e) => setRepeat(e.target.value)}
                    />
                </Field>
                {error && (
                    <Alert tone="bad" title="No se pudo continuar">
                        {error}
                    </Alert>
                )}
                <Button type="submit" size="lg" loading={busy} disabled={!password || !repeat}>
                    Guardar contraseña
                </Button>
            </form>
        </Sheet>
    );
}
