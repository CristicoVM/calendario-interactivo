'use client';

import { useEffect, useRef, useState } from 'react';
import { Bell, BellOff } from 'lucide-react';
import { getState, update, useAppState } from '../lib/store.js';
import { setWater, targetsOn, updateSettings } from '../lib/state.js';
import { todayISO } from '../lib/dates.js';
import { REMINDER_EVERY, REMINDER_ML, reminderDue, reminderPlan, waterReminderConfig } from '../lib/water-reminder.js';
import { useCommit } from './app-context.jsx';
import { Alert, Button, Field, Sheet, fmt, useToast } from './ui.jsx';

const LAST_KEY = 'nutrifit-water-last';

async function swRegistration() {
    if (!('serviceWorker' in navigator)) return null;
    try {
        return (await navigator.serviceWorker.getRegistration('/')) ?? (await navigator.serviceWorker.register('/sw.js'));
    } catch {
        return null;
    }
}

async function notify(title, body) {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return false;
    const reg = await swRegistration();
    try {
        if (reg) await reg.showNotification(title, { body, icon: '/icon-192.png', badge: '/icon-192.png', tag: 'water' });
        else new Notification(title, { body, icon: '/icon-192.png', tag: 'water' });
        return true;
    } catch {
        return false;
    }
}

/** Comprueba cada 30 s si toca recordar beber agua (mientras la app está abierta). */
export function WaterReminderRunner() {
    const toast = useToast();
    const toastRef = useRef(toast);
    toastRef.current = toast;
    useEffect(() => {
        const check = () => {
            const s = getState();
            if (!s?.profile) return;
            const cfg = waterReminderConfig(s.settings);
            if (!cfg.enabled) return;
            const date = todayISO();
            const drankMl = s.water[date] ?? 0;
            const goalMl = targetsOn(s, date)?.waterMl ?? 2000;
            const lastAt = Number(localStorage.getItem(LAST_KEY)) || 0;
            if (!reminderDue(cfg, { lastAt, drankMl, goalMl })) return;
            localStorage.setItem(LAST_KEY, String(Date.now()));
            const body = `Llevas ${fmt(drankMl / 1000, 2)} L de ${fmt(goalMl / 1000, 1)} L. Bebe ${cfg.ml} ml.`;
            if (document.visibilityState !== 'visible') notify('💧 Hora de beber agua', body);
            toastRef.current(`💧 Hora de beber ${cfg.ml} ml de agua`, 'good', {
                label: `+${cfg.ml} ml`,
                onClick: () => update((st) => setWater(st, todayISO(), (st.water[todayISO()] ?? 0) + cfg.ml))
            });
        };
        // Al empezar no se avisa de golpe: el primer aviso llega tras el intervalo.
        if (!localStorage.getItem(LAST_KEY)) localStorage.setItem(LAST_KEY, String(Date.now()));
        const t = setInterval(check, 30_000);
        document.addEventListener('visibilitychange', check);
        return () => {
            clearInterval(t);
            document.removeEventListener('visibilitychange', check);
        };
    }, []);
    return null;
}

/** Botón de campana para la tarjeta de agua + hoja de configuración. */
export function WaterReminderButton({ goalMl }) {
    const state = useAppState();
    const cfg = waterReminderConfig(state?.settings);
    const [open, setOpen] = useState(false);
    return (
        <>
            <Button variant="ghost" size="icon" onClick={() => setOpen(true)} aria-label={cfg.enabled ? 'Recordatorios de agua activados' : 'Configurar recordatorios de agua'}>
                {cfg.enabled ? <Bell className="h-4 w-4 text-protein" /> : <BellOff className="h-4 w-4 text-muted" />}
            </Button>
            <WaterReminderSheet open={open} onClose={() => setOpen(false)} cfg={cfg} goalMl={goalMl} />
        </>
    );
}

function WaterReminderSheet({ open, onClose, cfg, goalMl }) {
    const commit = useCommit();
    const toast = useToast();
    const [form, setForm] = useState(cfg);
    const [wasOpen, setWasOpen] = useState(false);
    const [perm, setPerm] = useState(null);
    if (open && !wasOpen) {
        setWasOpen(true);
        setForm(cfg);
        setPerm(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);
    }
    if (!open && wasOpen) setWasOpen(false);
    const plan = reminderPlan(form, goalMl);
    const set = (patch) => setForm((f) => ({ ...f, ...patch }));

    const save = async (enabled) => {
        const next = { ...form, enabled };
        if (enabled && typeof Notification !== 'undefined' && Notification.permission === 'default') {
            const p = await Notification.requestPermission().catch(() => 'denied');
            setPerm(p);
            if (p === 'granted') await swRegistration();
        }
        localStorage.setItem(LAST_KEY, String(Date.now()));
        commit((s) => updateSettings(s, { waterReminder: next }), enabled ? `Te recordaré beber ${next.ml} ml cada ${next.everyMin} min` : 'Recordatorios de agua desactivados');
        onClose();
        if (enabled && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            notify('💧 Recordatorios activados', `Te avisaré cada ${next.everyMin} min entre las ${next.from} y las ${next.to}.`).then((ok) => !ok && toast('Avisos dentro de la app activados'));
        }
    };

    return (
        <Sheet open={open} onClose={onClose} title="Recordatorios de agua" size="sm">
            <div className="grid gap-4">
                <Field label="Avisarme cada" id="wr-every">
                    <select id="wr-every" className="input" value={form.everyMin} onChange={(e) => set({ everyMin: Number(e.target.value) })}>
                        {REMINDER_EVERY.map((m) => (
                            <option key={m} value={m}>
                                {m < 60 ? `${m} minutos` : m === 60 ? '1 hora' : `${m / 60} horas`.replace('.5', ',5')}
                            </option>
                        ))}
                    </select>
                </Field>
                <Field label="Cantidad a beber en cada aviso" id="wr-ml">
                    <select id="wr-ml" className="input" value={form.ml} onChange={(e) => set({ ml: Number(e.target.value) })}>
                        {REMINDER_ML.map((m) => (
                            <option key={m} value={m}>
                                {m} ml
                            </option>
                        ))}
                    </select>
                </Field>
                <div className="grid grid-cols-2 gap-3">
                    <Field label="Desde" id="wr-from">
                        <input id="wr-from" type="time" className="input" value={form.from} onChange={(e) => set({ from: e.target.value })} />
                    </Field>
                    <Field label="Hasta" id="wr-to">
                        <input id="wr-to" type="time" className="input" value={form.to} onChange={(e) => set({ to: e.target.value })} />
                    </Field>
                </div>
                <p className="text-sm text-muted" data-testid="water-plan">
                    {plan.count} avisos de {form.ml} ml = {fmt(plan.totalMl / 1000, 1)} L al día. Tu objetivo es {fmt(goalMl / 1000, 1)} L.
                    {!plan.coversGoal && ' Sube la cantidad o acorta el intervalo para llegar.'}
                </p>
                {perm === 'denied' && <Alert tone="warn">Las notificaciones están bloqueadas para esta app. Verás los avisos dentro de la app; para recibirlos fuera, permítelas en los ajustes del navegador.</Alert>}
                <p className="text-xs text-muted">
                    Los avisos llegan mientras la app está abierta o en segundo plano reciente. En iPhone, añade la app a la pantalla de inicio (Compartir → «Añadir a pantalla de inicio») para poder recibir notificaciones. Al dejar de usarla un rato, el sistema puede pausarlos.
                </p>
                <div className="grid gap-2">
                    <Button onClick={() => save(true)}>
                        <Bell className="h-4 w-4" aria-hidden /> {cfg.enabled ? 'Guardar' : 'Activar recordatorios'}
                    </Button>
                    {cfg.enabled && (
                        <Button variant="outline" onClick={() => save(false)}>
                            <BellOff className="h-4 w-4" aria-hidden /> Desactivar
                        </Button>
                    )}
                </div>
            </div>
        </Sheet>
    );
}
