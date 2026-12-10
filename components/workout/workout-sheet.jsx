'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, Check, Copy, Plus, Search, Trash2, X } from 'lucide-react';
import { ACTIVITIES, EXERCISES, MUSCLES, WORKOUT_TYPES, estimateWorkoutKcal, exerciseHistory } from '../../lib/training.js';
import { normalizeText } from '../../lib/foods-db.js';
import { deleteWorkout, saveWorkout, validateWorkout, weightOn } from '../../lib/state.js';
import { formatShort } from '../../lib/dates.js';
import { useCommit } from '../app-context.jsx';
import { Alert, Button, Field, NumberInput, Segmented, Sheet, cx, fmt } from '../ui.jsx';
import { useConfirm } from '../ui.jsx';
import { getGuide } from '../../lib/exercise-guide.js';
import { ExerciseGuideSheet } from '../exercise/exercise-guide.jsx';

const RPE_TEXT = {
    1: 'Muy suave',
    2: 'Muy suave',
    3: 'Suave',
    4: 'Suave',
    5: 'Moderado',
    6: 'Moderado',
    7: 'Exigente',
    8: 'Muy exigente',
    9: 'Casi al máximo',
    10: 'Máximo'
};

function emptyForm(type = 'strength') {
    return { type, title: '', activityId: '', durationMin: '', distanceKm: '', rpe: 7, notes: '', exercises: [] };
}

function toForm(w, { asCopy, planned } = {}) {
    return {
        ...emptyForm(w.type),
        ...w,
        id: asCopy ? undefined : w.id,
        createdAt: asCopy ? undefined : w.createdAt,
        durationMin: String(w.durationMin ?? ''),
        distanceKm: w.distanceKm == null ? '' : String(w.distanceKm),
        rpe: w.rpe ?? 7,
        exercises: (w.exercises ?? []).map((ex) => ({ ...ex, sets: ex.sets.map((s) => ({ reps: String(s.reps), weightKg: String(s.weightKg ?? ''), done: asCopy ? !planned : s.done !== false })) }))
    };
}

/**
 * Hoja para crear, editar o duplicar un entrenamiento.
 * initial: entrenamiento existente (editar) o { template } (duplicar en `date`).
 */
export function WorkoutSheet({ open, onClose, state, date, initial }) {
    const commit = useCommit();
    const confirm = useConfirm();
    const [form, setForm] = useState(emptyForm());
    const [picking, setPicking] = useState(false);
    const [showErrors, setShowErrors] = useState(false);
    const [guideId, setGuideId] = useState(null);
    const editing = Boolean(initial && !initial.template);

    useEffect(() => {
        if (!open) return;
        setPicking(false);
        setShowErrors(false);
        setGuideId(null);
        if (initial?.template) setForm(toForm(initial.template, { asCopy: true, planned: initial.planned }));
        else if (initial) setForm(toForm(initial));
        else setForm(emptyForm());
    }, [open, initial]);

    const workoutDate = editing ? initial.date : date;
    const weightKg = weightOn(state, workoutDate);
    const candidate = { ...form, date: workoutDate, durationMin: Number(form.durationMin), distanceKm: form.distanceKm === '' ? null : Number(form.distanceKm), rpe: Number(form.rpe) };
    const errors = validateWorkout(candidate);
    const kcal = estimateWorkoutKcal(candidate, weightKg);
    const history = useMemo(() => exerciseHistory(state.workouts.filter((w) => w.id !== form.id)), [state.workouts, form.id]);
    const set = (patch) => setForm((f) => ({ ...f, ...patch }));
    const activity = ACTIVITIES.find((a) => a.id === form.activityId);

    const save = () => {
        if (errors.length) {
            setShowErrors(true);
            return;
        }
        if (commit((s) => saveWorkout(s, candidate, kcal), editing ? 'Entrenamiento actualizado' : 'Entrenamiento guardado')) onClose();
    };

    const remove = async () => {
        const ok = await confirm({ title: 'Eliminar entrenamiento', message: '¿Seguro que quieres eliminar este entrenamiento? No se puede deshacer.', confirmLabel: 'Eliminar', danger: true });
        if (ok && commit((s) => deleteWorkout(s, initial.id), 'Entrenamiento eliminado')) onClose();
    };

    const addExercise = (ex) => {
        // Precarga las series de la última vez que se hizo este ejercicio
        const key = ex.exerciseId || `custom:${ex.name}`;
        const lastW = [...state.workouts].filter((w) => w.type === 'strength').sort((a, b) => b.date.localeCompare(a.date)).find((w) => w.exercises?.some((e) => (e.exerciseId || `custom:${e.name}`) === key));
        const lastEx = lastW?.exercises.find((e) => (e.exerciseId || `custom:${e.name}`) === key);
        const sets = lastEx ? lastEx.sets.map((s) => ({ reps: String(s.reps), weightKg: String(s.weightKg ?? ''), done: true })) : [{ reps: '10', weightKg: '', done: true }];
        set({ exercises: [...form.exercises, { ...ex, sets }] });
        setPicking(false);
    };

    const updateEx = (i, patch) => set({ exercises: form.exercises.map((e, j) => (j === i ? { ...e, ...patch } : e)) });
    const updateSet = (i, k, patch) => updateEx(i, { sets: form.exercises[i].sets.map((s, j) => (j === k ? { ...s, ...patch } : s)) });

    const title = editing ? 'Editar entrenamiento' : initial?.template && !initial.planned ? 'Repetir entrenamiento' : 'Nuevo entrenamiento';

    return (
        <Sheet
            open={open}
            onClose={onClose}
            title={picking ? 'Elegir ejercicio' : title}
            size="lg"
            footer={
                !picking && (
                    <div className="flex items-center gap-2">
                        {editing && (
                            <Button variant="danger-ghost" size="icon" onClick={remove} aria-label="Eliminar entrenamiento">
                                <Trash2 className="h-5 w-5" />
                            </Button>
                        )}
                        <p className="flex-1 text-sm text-muted">
                            {kcal > 0 ? (
                                <>
                                    ≈ <span className="font-semibold text-fg">{fmt(kcal)} kcal</span> activas
                                </>
                            ) : (
                                'Completa la duración para estimar las kcal'
                            )}
                        </p>
                        <Button size="lg" onClick={save}>
                            Guardar
                        </Button>
                    </div>
                )
            }
        >
            {picking ? (
                <ExercisePicker onPick={addExercise} onBack={() => setPicking(false)} history={history} onGuide={setGuideId} />
            ) : (
                <div className="grid gap-5">
                    <Segmented
                        label="Tipo de entrenamiento"
                        value={form.type}
                        onChange={(type) => set({ type, activityId: type === form.type ? form.activityId : '' })}
                        options={WORKOUT_TYPES.map((t) => ({ value: t.id, label: t.label }))}
                    />
                    {form.type === 'strength' ? (
                        <>
                            <Field label="Nombre de la sesión (opcional)" id="wk-title">
                                <input id="wk-title" className="input" value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="p. ej. Pierna, Torso, Full body" maxLength={60} />
                            </Field>
                            <div className="grid gap-3">
                                {form.exercises.map((ex, i) => {
                                    const key = ex.exerciseId || `custom:${ex.name}`;
                                    const last = history[key]?.points.at(-1);
                                    return (
                                        <div key={`${key}-${i}`} className="rounded-2xl border border-border p-3" data-testid="exercise-card">
                                            <div className="mb-2 flex items-start justify-between gap-2">
                                                <div>
                                                    <p className="font-semibold">{ex.name}</p>
                                                    <p className="text-xs text-muted">
                                                        {MUSCLES[ex.muscle]}
                                                        {last && ` · Mejor reciente (${formatShort(last.date)}): ${fmt(last.weightKg, 1)} kg × ${last.reps}`}
                                                    </p>
                                                </div>
                                                <div className="flex shrink-0">
                                                    {getGuide(ex.exerciseId) && (
                                                        <Button variant="ghost" size="icon" onClick={() => setGuideId(ex.exerciseId)} aria-label={`Ver técnica de ${ex.name}`}>
                                                            <BookOpen className="h-4 w-4" />
                                                        </Button>
                                                    )}
                                                    <Button variant="ghost" size="icon" onClick={() => set({ exercises: form.exercises.filter((_, j) => j !== i) })} aria-label={`Quitar ${ex.name}`}>
                                                        <X className="h-4 w-4" />
                                                    </Button>
                                                </div>
                                            </div>
                                            <div className="grid grid-cols-[2rem_1fr_1fr_2.5rem_2.5rem] items-center gap-2 text-xs text-muted">
                                                <span>Serie</span>
                                                <span>Peso (kg)</span>
                                                <span>Reps</span>
                                                <span className="text-center">Hecha</span>
                                                <span />
                                            </div>
                                            {ex.sets.map((s, k) => (
                                                <div key={k} className="mt-1.5 grid grid-cols-[2rem_1fr_1fr_2.5rem_2.5rem] items-center gap-2">
                                                    <span className="text-center text-sm font-semibold text-muted">{k + 1}</span>
                                                    <NumberInput className="h-10 py-1.5" value={s.weightKg} onChange={(v) => updateSet(i, k, { weightKg: v })} aria-label={`Peso serie ${k + 1} de ${ex.name}`} placeholder="0" />
                                                    <NumberInput className="h-10 py-1.5" value={s.reps} onChange={(v) => updateSet(i, k, { reps: v })} decimals={false} aria-label={`Repeticiones serie ${k + 1} de ${ex.name}`} />
                                                    <button
                                                        type="button"
                                                        onClick={() => updateSet(i, k, { done: !s.done })}
                                                        aria-pressed={s.done}
                                                        aria-label={`Serie ${k + 1} completada`}
                                                        className={cx('grid h-10 w-10 place-items-center rounded-xl border', s.done ? 'border-primary bg-primary text-primary-fg' : 'border-border text-muted')}
                                                    >
                                                        <Check className="h-4 w-4" />
                                                    </button>
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        onClick={() => updateEx(i, { sets: ex.sets.filter((_, j) => j !== k) })}
                                                        disabled={ex.sets.length === 1}
                                                        aria-label={`Eliminar serie ${k + 1}`}
                                                    >
                                                        <Trash2 className="h-4 w-4" />
                                                    </Button>
                                                </div>
                                            ))}
                                            <Button variant="ghost" size="sm" className="mt-2" onClick={() => updateEx(i, { sets: [...ex.sets, { ...ex.sets.at(-1), done: true }] })}>
                                                <Copy className="h-4 w-4" aria-hidden /> Añadir serie
                                            </Button>
                                        </div>
                                    );
                                })}
                                <Button variant="outline" onClick={() => setPicking(true)}>
                                    <Plus className="h-4 w-4" aria-hidden /> Añadir ejercicio
                                </Button>
                            </div>
                        </>
                    ) : (
                        <>
                            <Field label="Actividad" id="wk-activity">
                                <select id="wk-activity" className="input" value={form.activityId} onChange={(e) => set({ activityId: e.target.value, title: ACTIVITIES.find((a) => a.id === e.target.value)?.name ?? '' })}>
                                    <option value="">Selecciona…</option>
                                    {ACTIVITIES.filter((a) => a.type === form.type).map((a) => (
                                        <option key={a.id} value={a.id}>
                                            {a.name}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                            {activity?.distance && (
                                <Field label="Distancia (km, opcional)" id="wk-dist" hint={activity.speedMet ? 'Con la distancia se calcula el ritmo y un gasto más preciso.' : undefined}>
                                    <NumberInput id="wk-dist" value={form.distanceKm} onChange={(v) => set({ distanceKm: v })} />
                                </Field>
                            )}
                        </>
                    )}
                    <Field label="Duración (minutos)" id="wk-duration">
                        <NumberInput id="wk-duration" value={form.durationMin} onChange={(v) => set({ durationMin: v })} decimals={false} placeholder="45" />
                    </Field>
                    {activity?.speedMet && Number(form.distanceKm) > 0 && Number(form.durationMin) > 0 && (
                        <p className="-mt-3 text-xs text-muted">
                            Ritmo: {Math.floor(Number(form.durationMin) / Number(form.distanceKm))}:
                            {String(Math.round(((Number(form.durationMin) / Number(form.distanceKm)) % 1) * 60)).padStart(2, '0')} min/km · {fmt(Number(form.distanceKm) / (Number(form.durationMin) / 60), 1)} km/h
                        </p>
                    )}
                    <Field label={`Esfuerzo percibido (RPE): ${form.rpe} · ${RPE_TEXT[form.rpe]}`} id="wk-rpe" hint="1 = muy suave · 10 = esfuerzo máximo.">
                        <input id="wk-rpe" type="range" min="1" max="10" step="1" value={form.rpe} onChange={(e) => set({ rpe: Number(e.target.value) })} className="w-full accent-[var(--primary)]" />
                    </Field>
                    <Field label="Notas (opcional)" id="wk-notes">
                        <textarea id="wk-notes" className="input min-h-20" value={form.notes} onChange={(e) => set({ notes: e.target.value })} maxLength={500} placeholder="Sensaciones, molestias, técnica…" />
                    </Field>
                    {showErrors && errors.length > 0 && (
                        <Alert tone="bad" title="Revisa el entrenamiento">
                            <ul className="list-disc pl-4">
                                {errors.map((e) => (
                                    <li key={e}>{e}</li>
                                ))}
                            </ul>
                        </Alert>
                    )}
                </div>
            )}
            <ExerciseGuideSheet
                id={guideId}
                onClose={() => setGuideId(null)}
                goal={state.profile?.goal}
                onAdd={
                    picking
                        ? (g) => {
                              setGuideId(null);
                              addExercise({ exerciseId: g.id, name: g.name, muscle: g.muscle });
                          }
                        : undefined
                }
            />
        </Sheet>
    );
}

function ExercisePicker({ onPick, onBack, history, onGuide }) {
    const [q, setQ] = useState('');
    const [customMuscle, setCustomMuscle] = useState('chest');
    const nq = normalizeText(q);
    const list = EXERCISES.filter((e) => !nq || normalizeText(`${e.name} ${MUSCLES[e.muscle]} ${e.equipment}`).includes(nq));
    const customUsed = Object.entries(history)
        .filter(([k]) => k.startsWith('custom:'))
        .map(([, h]) => ({ exerciseId: null, name: h.name, muscle: h.muscle ?? 'core' }))
        .filter((e) => !nq || normalizeText(e.name).includes(nq));
    const grouped = Object.keys(MUSCLES)
        .map((m) => [m, list.filter((e) => e.muscle === m)])
        .filter(([, l]) => l.length);
    return (
        <div className="grid gap-3">
            <div className="flex gap-2">
                <Button variant="ghost" size="icon" onClick={onBack} aria-label="Volver">
                    <ArrowLeft className="h-5 w-5" />
                </Button>
                <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
                    <input className="input pl-9" placeholder="Buscar ejercicio o músculo" value={q} onChange={(e) => setQ(e.target.value)} data-autofocus aria-label="Buscar ejercicio" />
                </div>
            </div>
            {customUsed.length > 0 && (
                <section>
                    <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Mis ejercicios</h3>
                    {customUsed.map((e) => (
                        <PickRow key={e.name} ex={e} onPick={onPick} last={history[`custom:${e.name}`]?.points.at(-1)} />
                    ))}
                </section>
            )}
            {grouped.map(([m, l]) => (
                <section key={m}>
                    <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">{MUSCLES[m]}</h3>
                    {l.map((e) => (
                        <PickRow key={e.id} ex={{ exerciseId: e.id, name: e.name, muscle: e.muscle, equipment: e.equipment }} onPick={onPick} onGuide={onGuide} last={history[e.id]?.points.at(-1)} />
                    ))}
                </section>
            ))}
            {q.trim().length >= 2 && (
                <div className="rounded-2xl border border-dashed border-border p-3">
                    <p className="mb-2 text-sm font-semibold">Crear «{q.trim()}»</p>
                    <div className="flex gap-2">
                        <select className="input flex-1" value={customMuscle} onChange={(e) => setCustomMuscle(e.target.value)} aria-label="Músculo principal">
                            {Object.entries(MUSCLES).map(([k, v]) => (
                                <option key={k} value={k}>
                                    {v}
                                </option>
                            ))}
                        </select>
                        <Button onClick={() => onPick({ exerciseId: null, name: q.trim().slice(0, 60), muscle: customMuscle })}>Crear</Button>
                    </div>
                </div>
            )}
        </div>
    );
}

function PickRow({ ex, onPick, onGuide, last }) {
    return (
        <div className="flex items-center gap-1">
            <button type="button" onClick={() => onPick({ exerciseId: ex.exerciseId, name: ex.name, muscle: ex.muscle })} className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-xl px-2 py-2.5 text-left hover:bg-surface-2">
                <span className="min-w-0">
                    <span className="block text-sm font-medium">{ex.name}</span>
                    {ex.equipment && <span className="block text-xs text-muted">{ex.equipment}</span>}
                </span>
                {last && (
                    <span className="shrink-0 text-xs text-muted">
                        {fmt(last.weightKg, 1)} kg × {last.reps}
                    </span>
                )}
            </button>
            {onGuide && ex.exerciseId && getGuide(ex.exerciseId) && (
                <Button variant="ghost" size="icon" onClick={() => onGuide(ex.exerciseId)} aria-label={`Ver técnica de ${ex.name}`}>
                    <BookOpen className="h-4 w-4" />
                </Button>
            )}
        </div>
    );
}
