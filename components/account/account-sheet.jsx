'use client';

import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { login, register, requestPasswordReset, useSyncStatus } from '../../lib/sync-client.js';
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
    const [forgot, setForgot] = useState(false);
    // Con botones de Google/… arriba, no se abre el teclado automáticamente.
    const hasProviders = Boolean(useSyncStatus().accounts?.providers?.length);
    if (open && !wasOpen) {
        setWasOpen(true);
        setForgot(false);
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

    if (forgot) {
        return (
            <Sheet open={open} onClose={onClose} title="Recuperar contraseña" size="sm">
                <ForgotPassword email={email} setEmail={setEmail} onBack={() => setForgot(false)} />
            </Sheet>
        );
    }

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
                {mode === 'login' && (
                    <button type="button" className="-mt-2 justify-self-start text-sm font-medium text-primary" onClick={() => { setError(null); setForgot(true); }}>
                        ¿Olvidaste tu contraseña?
                    </button>
                )}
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

function ForgotPassword({ email, setEmail, onBack }) {
    const accounts = useSyncStatus().accounts;
    const [busy, setBusy] = useState(false);
    const [sent, setSent] = useState(false);
    const [error, setError] = useState(null);
    const hasGoogle = accounts?.providers?.some((p) => p.id === 'google');
    const submit = async (e) => {
        e.preventDefault();
        setError(null);
        setBusy(true);
        try {
            await requestPasswordReset(email.trim());
            setSent(true);
        } catch (err) {
            setError(err.message || 'No se pudo enviar el correo.');
        } finally {
            setBusy(false);
        }
    };
    if (accounts && !accounts.mail) {
        return (
            <div className="grid gap-4">
                <Alert tone="warn" title="Recuperación por correo no disponible">
                    El servidor aún no tiene configurado el envío de correos.
                    {hasGoogle ? ' Si usas Google con este mismo email, entra con «Continuar con Google»: tu cuenta y tus datos se conservan, y luego puedes crear una contraseña nueva en Ajustes.' : ''}
                </Alert>
                {hasGoogle && <SocialButtons separator={false} />}
                <Button variant="outline" onClick={onBack}>
                    Volver
                </Button>
            </div>
        );
    }
    if (sent) {
        return (
            <div className="grid gap-4" data-testid="forgot-sent">
                <Alert tone="good" title="Revisa tu correo">
                    Si hay una cuenta con <strong>{email.trim()}</strong>, te hemos enviado un enlace para elegir una contraseña nueva. Caduca en 1 hora. Mira también en la carpeta de spam.
                </Alert>
                <Button variant="outline" onClick={onBack}>
                    Volver a iniciar sesión
                </Button>
            </div>
        );
    }
    return (
        <form onSubmit={submit} className="grid gap-4" noValidate>
            <p className="text-sm text-muted">Escribe el email de tu cuenta y te enviaremos un enlace para elegir una contraseña nueva.</p>
            <Field label="Email" id="forgot-email">
                <input id="forgot-email" type="email" className="input" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required data-autofocus />
            </Field>
            {error && (
                <Alert tone="bad" title="No se pudo continuar">
                    {error}
                </Alert>
            )}
            <Button type="submit" size="lg" loading={busy} disabled={!email.trim()}>
                Enviar enlace
            </Button>
            <Button variant="ghost" onClick={onBack}>
                Volver
            </Button>
        </form>
    );
}

function getStateSafe() {
    try {
        return getState();
    } catch {
        return null;
    }
}
