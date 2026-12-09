'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Camera, ChevronRight, Dumbbell, Scale, ScanBarcode, Search } from 'lucide-react';
import { useAppState } from '../lib/store.js';
import { MEAL_TYPES, sumEntries } from '../lib/nutrition.js';
import { addDays, formatLong, todayISO } from '../lib/dates.js';
import { useApp } from '../components/app-context.jsx';
import { PageHeader } from '../components/app-shell.jsx';
import { DateNav } from '../components/date-nav.jsx';
import { DaySummary, WaterCard, useDayData } from '../components/day-summary.jsx';
import { AddFoodSheet } from '../components/food/add-food-sheet.jsx';
import { WorkoutSheet } from '../components/workout/workout-sheet.jsx';
import { WorkoutCard } from '../components/workout/workout-card.jsx';
import { WeightSheet } from '../components/weight-sheet.jsx';
import { Card, SectionTitle, fmt, Button } from '../components/ui.jsx';
import { CloseDayCard } from '../components/close-day-card.jsx';
import { AdaptiveNudge } from '../components/progress/adaptive-card.jsx';

export default function TodayPage() {
    const state = useAppState();
    const { date } = useApp();
    const [food, setFood] = useState(null);
    const [workout, setWorkout] = useState(null);
    const [weightOpen, setWeightOpen] = useState(false);
    const { meals, workouts } = useDayData(state, date);
    const name = state.profile.name;
    const recentWeight = state.weights.some((w) => w.date > addDays(todayISO(), -7));

    const actions = [
        { label: 'Foto', more: ' de comida', icon: Camera, onClick: () => setFood({ tab: 'photo' }) },
        { label: 'Escanear', more: ' código de barras', icon: ScanBarcode, onClick: () => setFood({ tab: 'barcode' }) },
        { label: 'Buscar', more: ' alimento', icon: Search, onClick: () => setFood({ tab: 'search' }) },
        { label: 'Entreno', icon: Dumbbell, onClick: () => setWorkout({}) },
        { label: 'Peso', icon: Scale, onClick: () => setWeightOpen(true) }
    ];

    return (
        <>
            <PageHeader title={name ? `Hola, ${name}` : 'Hoy'} subtitle={formatLong(todayISO()).replace(/^./, (c) => c.toUpperCase())} />
            <DateNav />
            <div className="grid gap-4">
                <DaySummary state={state} date={date} />

                <div className="grid grid-cols-5 gap-2">
                    {actions.map(({ label, more, icon: Icon, onClick }) => (
                        <button key={label} type="button" onClick={onClick} className="card flex flex-col items-center gap-1.5 px-0.5 py-3 text-center text-xs font-medium hover:bg-surface-2">
                            <span className="grid h-10 w-10 place-items-center rounded-full bg-primary-soft text-primary">
                                <Icon className="h-5 w-5" aria-hidden />
                            </span>
                            <span>
                                {label}
                                {more && <span className="sr-only">{more}</span>}
                            </span>
                        </button>
                    ))}
                </div>

                <AdaptiveNudge state={state} />

                {!recentWeight && (
                    <Card className="flex items-center justify-between gap-3">
                        <p className="text-sm">
                            <span className="font-semibold">¿Te has pesado esta semana?</span>
                            <span className="block text-muted">Registrar el peso mantiene tus objetivos al día.</span>
                        </p>
                        <Button variant="secondary" onClick={() => setWeightOpen(true)}>
                            Registrar
                        </Button>
                    </Card>
                )}

                <Card>
                    <SectionTitle
                        action={
                            <Link href="/comidas" className="flex items-center text-sm font-medium text-primary">
                                Diario <ChevronRight className="h-4 w-4" aria-hidden />
                            </Link>
                        }
                    >
                        Comidas
                    </SectionTitle>
                    <ul className="grid gap-1">
                        {MEAL_TYPES.map((mt) => {
                            const items = meals.filter((m) => m.mealType === mt.id);
                            const t = sumEntries(items);
                            return (
                                <li key={mt.id}>
                                    <button type="button" onClick={() => setFood({ tab: 'search', mealType: mt.id })} className="flex w-full items-center justify-between rounded-xl px-2 py-2 text-left hover:bg-surface-2">
                                        <span>
                                            <span className="block text-sm font-medium">{mt.label}</span>
                                            <span className="block max-w-[14rem] truncate text-xs text-muted sm:max-w-md">{items.length ? items.map((i) => i.name).join(', ') : 'Toca para añadir'}</span>
                                        </span>
                                        <span className="text-sm font-semibold">{items.length ? `${fmt(t.kcal)} kcal` : '+'}</span>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                </Card>

                <CloseDayCard state={state} date={date} />

                <Card>
                    <SectionTitle
                        action={
                            <Link href="/entrenos" className="flex items-center text-sm font-medium text-primary">
                                Entrenos <ChevronRight className="h-4 w-4" aria-hidden />
                            </Link>
                        }
                    >
                        Entrenamiento
                    </SectionTitle>
                    {workouts.length ? (
                        <div className="grid grid-cols-1 gap-2">
                            {workouts.map((w) => (
                                <WorkoutCard key={w.id} w={w} onOpen={() => setWorkout({ edit: w })} />
                            ))}
                        </div>
                    ) : (
                        <div className="flex items-center justify-between gap-3">
                            <p className="text-sm text-muted">Sin entrenamientos este día.</p>
                            <Button variant="secondary" onClick={() => setWorkout({})}>
                                Registrar
                            </Button>
                        </div>
                    )}
                </Card>

                <WaterCard state={state} date={date} />
            </div>

            <AddFoodSheet open={Boolean(food)} onClose={() => setFood(null)} date={date} initialTab={food?.tab} defaultMealType={food?.mealType} />
            <WorkoutSheet open={Boolean(workout)} onClose={() => setWorkout(null)} state={state} date={date} initial={workout?.edit} />
            <WeightSheet open={weightOpen} onClose={() => setWeightOpen(false)} state={state} date={date > todayISO() ? todayISO() : date} />
        </>
    );
}
