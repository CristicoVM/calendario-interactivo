'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { BookOpen, ChevronRight, Info, PersonStanding, Play, Sparkles } from 'lucide-react';
import { DAYS, PLACES, recommendWorkout, recommendationToWorkout } from '../../lib/recommend.js';
import { updateSettings } from '../../lib/state.js';
import { useCommit } from '../app-context.jsx';
import { Button, Card, SectionTitle, cx, fmt } from '../ui.jsx';
import { BodyMap } from './body-map.jsx';

/** Tarjeta "Entreno recomendado": sesión propuesta según volumen y recuperación. */
export function RecommendCard({ state, today, onStart, onGuide }) {
    const commit = useCommit();
    const place = state.settings?.trainingPlace ?? 'gym';
    const [day, setDay] = useState(null);
    const [picking, setPicking] = useState(false);
    const [muscles, setMuscles] = useState([]);
    const custom = picking && muscles.length > 0;
    const rec = useMemo(
        () => recommendWorkout(state.workouts, today, { place, goal: state.profile?.goal, day: day ?? undefined, muscles: custom ? muscles : undefined }),
        [state.workouts, today, place, state.profile?.goal, day, custom, muscles]
    );

    const setPlace = (id) => commit((s) => updateSettings(s, { trainingPlace: id }));

    return (
        <Card className="mb-4" data-testid="recommend-card">
            <SectionTitle
                action={
                    <Link href="/ejercicios" className="flex items-center text-sm font-medium text-primary">
                        <BookOpen className="mr-1 h-4 w-4" aria-hidden /> Ejercicios <ChevronRight className="h-4 w-4" aria-hidden />
                    </Link>
                }
            >
                <span className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-primary" aria-hidden /> Entreno recomendado
                </span>
            </SectionTitle>

            <div className="mb-3 grid gap-2">
                <select className="input h-10 py-1.5 text-sm" value={place} onChange={(e) => setPlace(e.target.value)} aria-label="Dónde entrenas">
                    {PLACES.map((p) => (
                        <option key={p.id} value={p.id}>
                            Entreno en: {p.label}
                        </option>
                    ))}
                </select>
                <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Tipo de sesión">
                    {[[null, 'Automático'], ...Object.entries(DAYS).map(([id, d]) => [id, d.short])].map(([id, label]) => (
                        <button
                            key={label}
                            type="button"
                            role="radio"
                            aria-checked={day === id}
                            onClick={() => {
                                setDay(id);
                                setPicking(false);
                            }}
                            className={cx('shrink-0 rounded-full border px-3 py-1 text-xs font-semibold', !picking && day === id ? 'border-primary bg-primary text-primary-fg' : 'border-border text-muted hover:text-fg')}
                        >
                            {label}
                        </button>
                    ))}
                    <button
                        type="button"
                        role="radio"
                        aria-checked={picking}
                        onClick={() => setPicking(true)}
                        className={cx('flex shrink-0 items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold', picking ? 'border-primary bg-primary text-primary-fg' : 'border-border text-muted hover:text-fg')}
                    >
                        <PersonStanding className="h-3.5 w-3.5" aria-hidden /> Elegir músculos
                    </button>
                </div>
                {picking && (
                    <div className="rounded-2xl border border-border p-3">
                        <p className="mb-2 text-center text-sm font-semibold">Toca los músculos que quieres entrenar hoy</p>
                        <BodyMap selected={muscles} onChange={setMuscles} />
                    </div>
                )}
            </div>

            <p className="text-base font-semibold" data-testid="recommend-day">
                {rec.day.label}
            </p>
            <p className="mb-3 flex gap-1.5 text-xs text-muted">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                {picking && !custom ? 'Marca al menos un músculo; mientras tanto te propongo esta sesión.' : day && !picking ? 'Sesión elegida por ti.' : rec.reason} ≈ {rec.estMinutes} min · {rec.totalSets} series.
            </p>

            {rec.items.length ? (
                <ol className="mb-3 divide-y divide-border rounded-2xl border border-border">
                    {rec.items.map((i, k) => (
                        <li key={i.exercise.id}>
                            <button type="button" onClick={() => onGuide(i.exercise.id)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-surface-2" aria-label={`${i.exercise.name}: ver técnica`}>
                                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-bold text-primary">{k + 1}</span>
                                <span className="min-w-0 flex-1">
                                    <span className="block text-sm font-medium">{i.exercise.name}</span>
                                    <span className="block text-xs text-muted">
                                        {i.sets} × {i.reps} · {i.exercise.equipment}
                                        {i.last?.weightKg ? ` · última vez ${fmt(i.last.weightKg, 1)} kg × ${i.last.reps}` : ''}
                                    </span>
                                </span>
                                <BookOpen className="h-4 w-4 shrink-0 text-muted" aria-hidden />
                            </button>
                        </li>
                    ))}
                </ol>
            ) : (
                <p className="mb-3 text-sm text-muted">No hay ejercicios de esta sesión para el material elegido. Prueba con otro tipo de sesión.</p>
            )}

            <Button className="w-full" onClick={() => onStart(recommendationToWorkout(rec))} disabled={!rec.items.length}>
                <Play className="h-4 w-4" aria-hidden /> Empezar este entreno
            </Button>
        </Card>
    );
}
