'use client';

import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { login, register, useSyncStatus } from '../../lib/sync-client.js';
import { getState } from '../../lib/store.js';
import { Alert, Button, Field, Segmented, Sheet } from '../ui.jsx';
import { SocialButtons } from './social-buttons.jsx';

/** Iniciar sesión o crear cuenta. `onDone(user, mode)` se llama tras la primera sincronización. */
export function AccountSheet({ open, onClose, initialMode = 'login', onDone }) {
    const [mode, setMode] = useState(initialMode);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [show, setShow] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const [wasOpen, setWasOpen] = useState(false);
    // Con botones de Google/… arriba, no se abre el teclado automáticamente.
    const hasProviders = Boolean(useSyncStatus().accounts?.providers?.length);
    if (open && !wasOpen) {
        setWasOpen(true);
        setMode(initialMode);
        setError(null);
        setPassword('');
    }
    if (!open && wasOpen) setWasOpen(false);

    const hasLocal = Boolean(getStateSafe()?.profile);
    const submit = async (e) => {
        e.preventDefault();
        setError(null);
        if (mode === 'register' && password.length < 8) {
            setError('La contraseña debe tener al menos 8 caracteres.');
            return;
        }
        setBusy(true);
        try {
            const user = await (mode === 'login' ? login(email, password) : register(email, password));
            onDone?.(user, mode);
            onClose();
        } catch (err) {
            setError(err.message || 'No se pudo completar la operación.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <Sheet open={open} onClose={onClose} title={mode === 'login' ? 'Iniciar sesión' : 'Crear cuenta'} size="sm">
            <form onSubmit={submit} className="grid gap-4" noValidate>
                <Segmented
                    label="Tipo de acceso"
                    value={mode}
                    onChange={(m) => {
                        setMode(m);
                        setError(null);
                    }}
                    options={[
                        { value: 'login', label: 'Tengo cuenta' },
                        { value: 'register', label: 'Soy nuevo' }
                    ]}
                />
                <SocialButtons />
                <Field label="Email" id="acc-email">
                    <input
                        id="acc-email"
                        type="email"
                        className="input"
                        autoComplete="email"
                        inputMode="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        data-autofocus={hasProviders ? undefined : true}
                    />
                </Field>
                <Field label="Contraseña" id="acc-password" hint={mode === 'register' ? 'Mínimo 8 caracteres.' : null}>
                    <div className="relative">
                        <input
                            id="acc-password"
                            type={show ? 'text' : 'password'}
                            className="input pr-12"
                            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                            minLength={mode === 'register' ? 8 : undefined}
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
                {hasLocal && (
                    <p className="text-xs text-muted">
                        Los datos que ya tienes en este dispositivo se combinarán con los de tu cuenta; no se pierde nada.
                    </p>
                )}
                {error && (
                    <Alert tone="bad" title="No se pudo continuar">
                        {error}
                    </Alert>
                )}
                <Button type="submit" size="lg" loading={busy} disabled={!email || !password}>
                    {mode === 'login' ? 'Iniciar sesión' : 'Crear cuenta y sincronizar'}
                </Button>
                <p className="text-xs text-muted">
                    Con una cuenta, tus registros se guardan en el servidor de la app y se sincronizan entre tus dispositivos. La app sigue funcionando sin conexión. Las fotos que analizas no se guardan.
                </p>
            </form>
        </Sheet>
    );
}

function getStateSafe() {
    try {
        return getState();
    } catch {
        return null;
    }
}
