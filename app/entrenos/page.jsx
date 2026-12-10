'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Dumbbell, Plus } from 'lucide-react';
import { useAppState } from '../../lib/store.js';
import { addDays, startOfWeek, todayISO } from '../../lib/dates.js';
import { workoutsOn } from '../../lib/state.js';
import { weekStreak, workoutVolume } from '../../lib/training.js';
import { useApp } from '../../components/app-context.jsx';
import { PageHeader } from '../../components/app-shell.jsx';
import { DateNav } from '../../components/date-nav.jsx';
import { WorkoutSheet } from '../../components/workout/workout-sheet.jsx';
import { WorkoutCard } from '../../components/workout/workout-card.jsx';
import { Button, Card, EmptyState, SectionTitle, fmt } from '../../components/ui.jsx';
import { RecommendCard } from '../../components/workout/recommend-card.jsx';
import { CardioCard } from '../../components/workout/cardio-card.jsx';
import { ExerciseGuideSheet } from '../../components/exercise/exercise-guide.jsx';

export default function WorkoutsPage() {
    const state = useAppState();
    const { date } = useApp();
    const [sheet, setSheet] = useState(null);
    const [guideId, setGuideId] = useState(null);
    const dayWorkouts = workoutsOn(state, date);
    const today = todayISO();
    const ws = startOfWeek(today);
    const week = state.workouts.filter((w) => w.date >= ws && w.date <= addDays(ws, 6));
    const initial = useMemo(() => sheet?.edit ?? (sheet?.template ? { template: sheet.template, planned: sheet.planned } : undefined), [sheet]);
    const recent = [...state.workouts].sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt ?? '').localeCompare(a.createdAt ?? '')).slice(0, 12);

    return (
        <>
            <PageHeader title="Entrenos" subtitle="Fuerza, cardio y deporte" />
            <Card className="mb-4">
                <SectionTitle
                    action={
                        <Link href="/progreso?tab=entreno" className="flex items-center text-sm font-medium text-primary">
                            Análisis <ChevronRight className="h-4 w-4" aria-hidden />
                        </Link>
                    }
                >
                    Esta semana
                </SectionTitle>
                <dl className="grid grid-cols-4 gap-2 text-center">
                    {[
                        ['Sesiones', week.length],
                        ['Minutos', week.reduce((s, w) => s + w.durationMin, 0)],
                        ['Series', week.reduce((s, w) => s + workoutVolume(w).sets, 0)],
                        ['Racha', `${weekStreak(state.workouts, today)} sem`]
                    ].map(([k, v]) => (
                        <div key={k} className="rounded-xl bg-surface-2 p-2">
                            <dd className="text-lg font-bold">{typeof v === 'number' ? fmt(v) : v}</dd>
                            <dt className="text-xs text-muted">{k}</dt>
                        </div>
                    ))}
                </dl>
            </Card>

            <RecommendCard state={state} today={today} onStart={(w) => setSheet({ template: w, planned: true })} onGuide={setGuideId} />
            <CardioCard state={state} onStart={(w) => setSheet({ template: w, planned: true })} />

            <DateNav />
            <section className="mb-6" aria-label="Entrenamientos del día">
                {dayWorkouts.length ? (
                    <div className="grid grid-cols-1 gap-2">
                        {dayWorkouts.map((w) => (
                            <WorkoutCard key={w.id} w={w} onOpen={() => setSheet({ edit: w })} />
                        ))}
                        <Button variant="outline" onClick={() => setSheet({})}>
                            <Plus className="h-4 w-4" aria-hidden /> Añadir otro
                        </Button>
                    </div>
                ) : (
                    <Card>
                        <EmptyState icon={Dumbbell} title="Sin entrenamientos este día" action={<Button onClick={() => setSheet({})}>Registrar entreno</Button>}>
                            Registra una sesión de fuerza, cardio, deporte o movilidad.
                        </EmptyState>
                    </Card>
                )}
            </section>

            {recent.length > 0 && (
                <section>
                    <SectionTitle>Historial reciente</SectionTitle>
                    <p className="-mt-2 mb-3 text-xs text-muted">Pulsa el icono de repetir para copiar un entreno al día seleccionado con las mismas series.</p>
                    <div className="grid grid-cols-1 gap-2">
                        {recent.map((w) => (
                            <WorkoutCard key={w.id} w={w} showDate onOpen={() => setSheet({ edit: w })} onRepeat={() => setSheet({ template: w })} />
                        ))}
                    </div>
                </section>
            )}

            <ExerciseGuideSheet id={guideId} onClose={() => setGuideId(null)} goal={state.profile?.goal} />
            <WorkoutSheet
                open={Boolean(sheet)}
                onClose={() => setSheet(null)}
                state={state}
                date={date}
                initial={initial}
            />
        </>
    );
}
