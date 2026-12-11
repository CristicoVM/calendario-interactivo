'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CloudOff, Cloud, KeyRound, LogOut, MailCheck, RefreshCw, Trash2, UserRound } from 'lucide-react';
import { changePassword, deleteAccount, logout, resendVerification, syncNow, useSyncStatus } from '../../lib/sync-client.js';
import { Alert, Badge, Button, Card, Field, SectionTitle, Sheet, useToast } from '../ui.jsx';
import { AccountSheet } from './account-sheet.jsx';

export function timeAgo(iso) {
    if (!iso) return null;
    const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 45) return 'hace un momento';
    const m = Math.round(s / 60);
    if (m < 60) return `hace ${m} min`;
    const h = Math.round(m / 60);
    if (h < 24) return `hace ${h} h`;
    return new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

export function SyncBadge({ sync }) {
    if (!sync.user) return null;
    if (sync.phase === 'syncing') return <Badge tone="primary"><RefreshCw className="h-3 w-3 animate-spin" aria-hidden /> Sincronizando</Badge>;
    if (sync.phase === 'offline') return <Badge tone="warn"><CloudOff className="h-3 w-3" aria-hidden /> Sin conexión</Badge>;
    if (sync.phase === 'expired' || sync.phase === 'error') return <Badge tone="bad"><CloudOff className="h-3 w-3" aria-hidden /> No sincronizado</Badge>;
    if (sync.pending) return <Badge tone="warn"><Cloud className="h-3 w-3" aria-hidden /> Cambios pendientes</Badge>;
    return <Badge tone="good"><Cloud className="h-3 w-3" aria-hidden /> Sincronizado</Badge>;
}

export function AccountCard() {
    const sync = useSyncStatus();
        const toast = useToast();
    const [sheet, setSheet] = useState(null);
    const [pwOpen, setPwOpen] = useState(false);
    const [delOpen, setDelOpen] = useState(false);
    const [logoutOpen, setLogoutOpen] = useState(false);

    const accountsOff = sync.accounts && !sync.accounts.configured;

    return (
        <Card>
            <SectionTitle action={<SyncBadge sync={sync} />}>Cuenta y sincronización</SectionTitle>
            {!sync.user ? (
                <>
                    <p className="mb-3 text-sm text-muted">
                        Crea una cuenta gratuita para guardar tus datos en la nube y usarlos en el móvil, la tableta y el ordenador. Sin cuenta, todo se queda en este dispositivo.
                    </p>
                    {accountsOff ? (
                        <Alert tone="warn" title="Cuentas no disponibles en este servidor">
                            {sync.accounts.reason || 'El administrador debe configurar las cuentas.'}
                        </Alert>
                    ) : (
                        <div className="grid gap-2 sm:grid-cols-2">
                            <Button onClick={() => setSheet('register')} disabled={!sync.accounts}>
                                Crear cuenta
                            </Button>
                            <Button variant="outline" onClick={() => setSheet('login')} disabled={!sync.accounts}>
                                Iniciar sesión
                            </Button>
                        </div>
                    )}
                </>
            ) : (
                <>
                    <div className="mb-3 flex items-center gap-3">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary-soft text-primary">
                            <UserRound className="h-5 w-5" aria-hidden />
                        </span>
                        <div className="min-w-0">
                            <p className="truncate font-medium" data-testid="account-email">{sync.user.email}</p>
                            <p className="text-xs text-muted" data-testid="sync-status">
                                {sync.phase === 'syncing'
                                    ? 'Sincronizando…'
                                    : sync.lastSyncAt
                                      ? `Última sincronización ${timeAgo(sync.lastSyncAt)}`
                                      : 'Aún no sincronizado'}
                            </p>
                            {sync.user.providers?.length > 0 && (
                                <p className="text-xs text-muted" data-testid="account-providers">
                                    Conectada con {sync.user.providers.map(providerLabel).join(', ')}
                                </p>
                            )}
                        </div>
                    </div>
                    {sync.user.emailVerified ? (
                        <p className="-mt-1 mb-3 flex items-center gap-1.5 text-xs font-medium text-good" data-testid="email-verified">
                            <MailCheck className="h-3.5 w-3.5" aria-hidden /> Correo confirmado
                        </p>
                    ) : (
                        sync.accounts?.mail && <VerifyEmailNotice />
                    )}
                    {sync.phase === 'expired' && (
                        <Alert tone="warn" title="Sesión caducada" className="mb-3">
                            {sync.error}{' '}
                            <button type="button" className="font-semibold underline" onClick={() => setSheet('login')}>
                                Iniciar sesión
                            </button>
                        </Alert>
                    )}
                    {sync.phase === 'error' && (
                        <Alert tone="bad" title="Error al sincronizar" className="mb-3">
                            {sync.error}
                        </Alert>
                    )}
                    {sync.phase === 'offline' && (
                        <Alert tone="warn" title="Sin conexión" className="mb-3">
                            Tus cambios se guardan en este dispositivo y se subirán cuando vuelva la conexión.
                        </Alert>
                    )}
                    <div className="grid gap-2 sm:grid-cols-2">
                        <Button variant="outline" onClick={() => syncNow().then(() => toast('Sincronización completada'))} loading={sync.phase === 'syncing'}>
                            <RefreshCw className="h-4 w-4" aria-hidden /> Sincronizar ahora
                        </Button>
                        <Button variant="outline" onClick={() => setPwOpen(true)}>
                            <KeyRound className="h-4 w-4" aria-hidden /> {sync.user.hasPassword === false ? 'Crear contraseña' : 'Cambiar contraseña'}
                        </Button>
                        <Button variant="outline" onClick={() => setLogoutOpen(true)}>
                            <LogOut className="h-4 w-4" aria-hidden /> Cerrar sesión
                        </Button>
                        <Button variant="danger-ghost" onClick={() => setDelOpen(true)}>
                            <Trash2 className="h-4 w-4" aria-hidden /> Eliminar cuenta
                        </Button>
                    </div>
                </>
            )}
            <AccountSheet
                open={Boolean(sheet)}
                initialMode={sheet ?? 'login'}
                onClose={() => setSheet(null)}
                onDone={(u, mode) => toast(mode === 'register' ? 'Cuenta creada. Tus datos ya se sincronizan.' : `Sesión iniciada como ${u.email}`)}
            />
            <PasswordSheet open={pwOpen} onClose={() => setPwOpen(false)} hasPassword={sync.user?.hasPassword !== false} />
            <DeleteAccountSheet open={delOpen} onClose={() => setDelOpen(false)} hasPassword={sync.user?.hasPassword !== false} />
            <LogoutSheet open={logoutOpen} onClose={() => setLogoutOpen(false)} />
        </Card>
    );
}

const PROVIDER_LABELS = { google: 'Google', microsoft: 'Microsoft', github: 'GitHub', facebook: 'Facebook' };
const providerLabel = (id) => PROVIDER_LABELS[id] ?? id;

function PasswordSheet({ open, onClose, hasPassword }) {
    const toast = useToast();
    const [current, setCurrent] = useState('');
    const [next, setNext] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const submit = async (e) => {
        e.preventDefault();
        setError(null);
        if (next.length < 8) return setError('La nueva contraseña debe tener al menos 8 caracteres.');
        setBusy(true);
        try {
            await changePassword(current, next);
            toast(hasPassword ? 'Contraseña cambiada. Los demás dispositivos tendrán que volver a iniciar sesión.' : 'Contraseña creada. Ya puedes entrar también con tu email.');
            setCurrent('');
            setNext('');
            onClose();
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    };
    return (
        <Sheet open={open} onClose={onClose} title={hasPassword ? 'Cambiar contraseña' : 'Crear contraseña'} size="sm">
            <form className="grid gap-4" onSubmit={submit}>
                {hasPassword ? (
                    <Field label="Contraseña actual" id="pw-current">
                        <input id="pw-current" type="password" className="input" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} data-autofocus />
                    </Field>
                ) : (
                    <p className="text-sm text-muted">Creaste la cuenta con un proveedor externo. Añade una contraseña para entrar también con tu email.</p>
                )}
                <Field label="Nueva contraseña" id="pw-next" hint="Mínimo 8 caracteres.">
                    <input id="pw-next" type="password" className="input" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
                </Field>
                {error && <Alert tone="bad">{error}</Alert>}
                <Button type="submit" loading={busy} disabled={(hasPassword && !current) || !next}>
                    Guardar contraseña
                </Button>
            </form>
        </Sheet>
    );
}

function DeleteAccountSheet({ open, onClose, hasPassword }) {
    const toast = useToast();
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const submit = async (e) => {
        e.preventDefault();
        setError(null);
        setBusy(true);
        try {
            await deleteAccount(password);
            toast('Cuenta eliminada. Los datos de este dispositivo se conservan.');
            setPassword('');
            onClose();
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    };
    return (
        <Sheet open={open} onClose={onClose} title="Eliminar cuenta" size="sm">
            <form className="grid gap-4" onSubmit={submit}>
                <p className="text-sm text-muted">
                    Se borrarán tu cuenta y todos los datos guardados en el servidor. Los datos de este dispositivo se conservan (puedes borrarlos después desde «Tus datos»). Esta acción no se puede deshacer.
                </p>
                {hasPassword ? (
                    <Field label="Confirma con tu contraseña" id="del-password">
                        <input id="del-password" type="password" className="input" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} data-autofocus />
                    </Field>
                ) : (
                    <Field label="Escribe tu email para confirmar" id="del-password">
                        <input id="del-password" type="email" className="input" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} data-autofocus />
                    </Field>
                )}
                {error && <Alert tone="bad">{error}</Alert>}
                <Button type="submit" variant="danger" loading={busy} disabled={!password}>
                    Eliminar cuenta definitivamente
                </Button>
            </form>
        </Sheet>
    );
}

function LogoutSheet({ open, onClose }) {
    const toast = useToast();
    const router = useRouter();
    const [busy, setBusy] = useState(null);
    const run = async (clearDevice) => {
        setBusy(clearDevice ? 'clear' : 'keep');
        try {
            await logout({ clearDevice });
            toast(clearDevice ? 'Sesión cerrada y datos borrados de este dispositivo.' : 'Sesión cerrada. Los datos siguen en este dispositivo.');
            onClose();
            if (clearDevice) router.replace('/');
        } finally {
            setBusy(null);
        }
    };
    return (
        <Sheet
            open={open}
            onClose={onClose}
            title="Cerrar sesión"
            size="sm"
            footer={
                <div className="grid gap-2">
                    <Button onClick={() => run(false)} loading={busy === 'keep'} disabled={Boolean(busy)} data-autofocus>
                        Cerrar sesión y conservar los datos aquí
                    </Button>
                    <Button variant="danger-ghost" onClick={() => run(true)} loading={busy === 'clear'} disabled={Boolean(busy)}>
                        Cerrar sesión y borrar este dispositivo
                    </Button>
                    <Button variant="ghost" onClick={onClose} disabled={Boolean(busy)}>
                        Cancelar
                    </Button>
                </div>
            }
        >
            <p className="text-sm text-muted">
                Tus datos seguirán guardados en tu cuenta. Si este dispositivo es compartido, elige borrar los datos de este dispositivo.
            </p>
        </Sheet>
    );
}

function VerifyEmailNotice() {
    const toast = useToast();
    const [busy, setBusy] = useState(false);
    const [sent, setSent] = useState(false);
    const resend = async () => {
        setBusy(true);
        try {
            await resendVerification();
            setSent(true);
            toast('Correo enviado. Revisa tu bandeja de entrada.');
        } catch (err) {
            toast(err.message, 'bad');
        } finally {
            setBusy(false);
        }
    };
    return (
        <Alert tone="warn" title="Confirma tu correo" className="mb-3">
            {sent ? 'Te hemos enviado un enlace. Ábrelo desde este u otro dispositivo (mira también en spam).' : 'Así podrás recuperar tu cuenta si olvidas la contraseña.'}{' '}
            <button type="button" className="font-semibold text-primary" onClick={resend} disabled={busy}>
                {busy ? 'Enviando…' : sent ? 'Reenviar' : 'Enviar enlace de confirmación'}
            </button>
        </Alert>
    );
}
