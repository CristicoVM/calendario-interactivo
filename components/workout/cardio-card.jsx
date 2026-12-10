'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Footprints, HeartPulse, Pause, Play, Save, Square } from 'lucide-react';
import { LEVELS, createStepDetector, sessionToWorkout, strideM, treadmillSessions, walkKcal } from '../../lib/cardio.js';
import { updateSettings, weightOn } from '../../lib/state.js';
import { todayISO } from '../../lib/dates.js';
import { useCommit } from '../app-context.jsx';
import { Alert, Button, Card, SectionTitle, Segmented, cx, fmt } from '../ui.jsx';

/** Cardio: sesión de cinta con velocidad e inclinación, o contador de pasos si no hay cinta. */
export function CardioCard({ state, onStart }) {
    const commit = useCommit();
    const mode = state.settings?.cardioMode ?? 'treadmill';
    const level = state.settings?.cardioLevel ?? 'beginner';
    return (
        <Card className="mb-4" data-testid="cardio-card">
            <SectionTitle>
                <span className="flex items-center gap-2">
                    <HeartPulse className="h-4 w-4 text-primary" aria-hidden /> Cardio recomendado
                </span>
            </SectionTitle>
            <Segmented
                label="Dónde haces cardio"
                className="mb-3"
                value={mode}
                onChange={(v) => commit((s) => updateSettings(s, { cardioMode: v }))}
                options={[
                    { value: 'treadmill', label: 'Tengo cinta' },
                    { value: 'steps', label: 'Sin cinta: contar pasos' }
                ]}
            />
            {mode === 'treadmill' ? (
                <Treadmill state={state} level={level} setLevel={(v) => commit((s) => updateSettings(s, { cardioLevel: v }))} onStart={onStart} />
            ) : (
                <StepCounter state={state} onStart={onStart} />
            )}
        </Card>
    );
}

function Treadmill({ state, level, setLevel, onStart }) {
    const weightKg = weightOn(state, todayISO()) ?? 70;
    const sessions = useMemo(() => treadmillSessions({ level, goal: state.profile?.goal, weightKg }), [level, state.profile?.goal, weightKg]);
    const [pick, setPick] = useState(0);
    const s = sessions[pick];
    return (
        <>
            <Segmented label="Tu nivel" size="sm" className="mb-3" value={level} onChange={setLevel} options={LEVELS.map((l) => ({ value: l.id, label: l.label }))} />
            <div className="mb-3 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Tipo de sesión de cinta">
                {sessions.map((x, i) => (
                    <button
                        key={x.id}
                        type="button"
                        role="radio"
                        aria-checked={pick === i}
                        onClick={() => setPick(i)}
                        className={cx('rounded-full border px-3 py-1 text-xs font-semibold', pick === i ? 'border-primary bg-primary text-primary-fg' : 'border-border text-muted hover:text-fg')}
                    >
                        {x.title}
                        {i === 0 ? ' ★' : ''}
                    </button>
                ))}
            </div>
            <p className="text-sm text-muted">{s.why}</p>
            <p className="mt-1 text-xs text-muted">
                ≈ {fmt(s.minutes)} min · {fmt(s.distanceKm, 1)} km · {fmt(s.kcal)} kcal {pick === 0 && '· ★ la mejor para tu objetivo'}
            </p>
            <table className="mt-3 w-full text-sm" data-testid="treadmill-table">
                <thead>
                    <tr className="text-left text-xs text-muted">
                        <th className="py-1 font-medium">Tramo</th>
                        <th className="py-1 text-right font-medium">Min</th>
                        <th className="py-1 text-right font-medium">Velocidad</th>
                        <th className="py-1 text-right font-medium">Inclinación</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-border">
                    {compact(s.segments).map((g, i) => (
                        <tr key={i}>
                            <td className="py-1.5">{g.name}</td>
                            <td className="py-1.5 text-right">{g.minutes}</td>
                            <td className="py-1.5 text-right font-semibold">{fmt(g.speedKmh, 1)} km/h</td>
                            <td className="py-1.5 text-right font-semibold">{g.inclinePct} %</td>
                        </tr>
                    ))}
                </tbody>
            </table>
            <p className="mt-2 text-xs text-muted">Si no puedes hablar en frases cortas en los tramos suaves, baja 0,5 km/h o 1-2 % de inclinación. No te agarres a la barandilla: reduce el esfuerzo real.</p>
            <Button className="mt-3 w-full" variant="outline" onClick={() => onStart(sessionToWorkout(s))}>
                <Save className="h-4 w-4" aria-hidden /> Registrar esta sesión
            </Button>
        </>
    );
}

/** Agrupa las series de intervalos repetidas en una fila ("Rápido ×6"). */
function compact(segments) {
    const out = [];
    for (const s of segments) {
        const base = s.name.replace(/ \d+\/\d+$/, '');
        const prev = out.at(-1);
        const prev2 = out.at(-2);
        if (base !== s.name && prev2 && prev2.base === base && prev2.speedKmh === s.speedKmh) {
            prev2.count++;
            continue;
        }
        if (base !== s.name && prev && prev.base === base) {
            prev.count++;
            continue;
        }
        out.push({ ...s, base, count: 1 });
    }
    return out.map((g) => ({ ...g, name: g.count > 1 ? `${g.base} ×${g.count}` : g.base, minutes: g.count > 1 ? `${g.minutes.toLocaleString('es-ES')} c/u` : g.minutes.toLocaleString('es-ES') }));
}

function StepCounter({ state, onStart }) {
    const [status, setStatus] = useState('idle'); // idle | running | paused
    const [steps, setSteps] = useState(0);
    const [elapsed, setElapsed] = useState(0);
    const [error, setError] = useState(null);
    const detector = useRef(createStepDetector());
    const startedAt = useRef(0);
    const accumulated = useRef(0);
    const wakeLock = useRef(null);
    const weightKg = weightOn(state, todayISO()) ?? 70;
    const km = (steps * strideM(state.profile?.heightCm)) / 1000;
    const goal = state.settings?.stepGoal ?? 8000;

    useEffect(() => {
        if (status !== 'running') return undefined;
        let got = false;
        const silent = setTimeout(() => !got && setError('No llegan datos del sensor de movimiento. Cuenta pasos desde el móvil (en el ordenador no funciona).'), 6000);
        const onMotion = (e) => {
            const a = e.accelerationIncludingGravity;
            if (!a || a.x == null) return;
            if (!got) {
                got = true;
                setError(null);
            }
            if (detector.current.push(a.x, a.y, a.z, e.timeStamp)) setSteps(detector.current.steps);
        };
        const tick = setInterval(() => setElapsed(accumulated.current + (Date.now() - startedAt.current)), 1000);
        window.addEventListener('devicemotion', onMotion);
        return () => {
            window.removeEventListener('devicemotion', onMotion);
            clearInterval(tick);
            clearTimeout(silent);
        };
    }, [status]);

    const start = async () => {
        setError(null);
        if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) {
            setError('Este dispositivo no tiene sensor de movimiento. Usa el móvil para contar pasos.');
            return;
        }
        try {
            // iPhone: hay que pedir permiso para leer el movimiento
            if (typeof DeviceMotionEvent.requestPermission === 'function') {
                const r = await DeviceMotionEvent.requestPermission();
                if (r !== 'granted') {
                    setError('Sin permiso para el sensor de movimiento. Actívalo en Ajustes del iPhone → Safari → Movimiento y orientación.');
                    return;
                }
            }
            // Mantener la pantalla encendida (sin esperar: si no se concede, se cuenta igual)
            navigator.wakeLock
                ?.request('screen')
                .then((l) => (wakeLock.current = l))
                .catch(() => {});
        } catch {
            /* sin bloqueo de pantalla: se sigue contando mientras esté abierta */
        }
        startedAt.current = Date.now();
        setStatus('running');
    };
    const pause = () => {
        accumulated.current += Date.now() - startedAt.current;
        setStatus('paused');
        wakeLock.current?.release?.();
    };
    const reset = () => {
        detector.current.reset();
        accumulated.current = 0;
        setSteps(0);
        setElapsed(0);
        setStatus('idle');
        wakeLock.current?.release?.();
    };
    const save = () => {
        const minutes = Math.max(1, Math.round(elapsed / 60000));
        onStart({
            type: 'cardio',
            activityId: 'caminar',
            title: 'Caminata',
            durationMin: minutes,
            distanceKm: Math.round(km * 100) / 100,
            steps,
            rpe: 4,
            notes: `${steps} pasos contados con el móvil.`
        });
        reset();
    };
    const mm = Math.floor(elapsed / 60000);
    const ss = String(Math.floor((elapsed % 60000) / 1000)).padStart(2, '0');

    return (
        <div data-testid="step-counter">
            <div className="flex items-center gap-4">
                <div className="relative grid h-28 w-28 shrink-0 place-items-center">
                    <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden>
                        <circle cx="50" cy="50" r="44" fill="none" strokeWidth="8" className="stroke-surface-2" />
                        <circle cx="50" cy="50" r="44" fill="none" strokeWidth="8" strokeLinecap="round" className="stroke-primary transition-all" strokeDasharray={`${Math.min(1, steps / goal) * 276.5} 276.5`} />
                    </svg>
                    <div className="text-center">
                        <p className="text-2xl font-bold" data-testid="step-count">
                            {fmt(steps)}
                        </p>
                        <p className="text-[11px] text-muted">de {fmt(goal)} pasos</p>
                    </div>
                </div>
                <dl className="grid flex-1 grid-cols-1 gap-1 text-sm">
                    <div className="flex justify-between">
                        <dt className="text-muted">Tiempo</dt>
                        <dd className="font-semibold">
                            {mm}:{ss}
                        </dd>
                    </div>
                    <div className="flex justify-between">
                        <dt className="text-muted">Distancia</dt>
                        <dd className="font-semibold">{fmt(km, 2)} km</dd>
                    </div>
                    <div className="flex justify-between">
                        <dt className="text-muted">Calorías</dt>
                        <dd className="font-semibold">{fmt(walkKcal(km, weightKg))} kcal</dd>
                    </div>
                </dl>
            </div>
            <p className="mt-3 text-xs text-muted">
                <Footprints className="mr-1 inline h-3.5 w-3.5" aria-hidden />
                Lleva el móvil en el bolsillo o en la mano y deja la app abierta: el navegador solo cuenta pasos mientras la app está en pantalla. Objetivo recomendado: 7.000-10.000 pasos al día.
            </p>
            {error && (
                <Alert tone="warn" className="mt-3">
                    {error}
                </Alert>
            )}
            <div className="mt-3 grid grid-cols-2 gap-2">
                {status === 'running' ? (
                    <Button variant="outline" onClick={pause}>
                        <Pause className="h-4 w-4" aria-hidden /> Pausar
                    </Button>
                ) : (
                    <Button onClick={start} className={status === 'idle' ? 'col-span-2' : undefined}>
                        <Play className="h-4 w-4" aria-hidden /> {status === 'paused' ? 'Seguir' : 'Empezar a contar'}
                    </Button>
                )}
                {status !== 'idle' && (
                    <Button variant="outline" onClick={save} disabled={steps === 0}>
                        <Square className="h-4 w-4" aria-hidden /> Terminar y guardar
                    </Button>
                )}
            </div>
        </div>
    );
}
