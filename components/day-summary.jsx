'use client';

import { Flame, Minus, Plus, Droplet } from 'lucide-react';
import { mealsOn, setWater, targetsOn, workoutsOn } from '../lib/state.js';
import { sumEntries } from '../lib/nutrition.js';
import { useCommit } from './app-context.jsx';
import { Ring } from './charts.jsx';
import { Button, Card, ProgressBar, fmt } from './ui.jsx';
import { WaterReminderButton } from './water-reminder.jsx';

export function useDayData(state, date) {
    const targets = targetsOn(state, date);
    const meals = mealsOn(state, date);
    const totals = sumEntries(meals);
    const workouts = workoutsOn(state, date);
    const burned = workouts.reduce((s, w) => s + (w.kcal || 0), 0);
    const budget = targets ? targets.calories + (state.settings.addExerciseCalories ? burned : 0) : 0;
    return { targets, meals, totals, workouts, burned, budget, remaining: budget - totals.kcal };
}

export function DaySummary({ state, date }) {
    const { targets, totals, burned, budget, remaining } = useDayData(state, date);
    if (!targets) return null;
    const macros = [
        { label: 'Proteína', v: totals.protein, t: targets.proteinG, color: 'var(--protein)' },
        { label: 'Carbohidratos', v: totals.carbs, t: targets.carbsG, color: 'var(--carbs)' },
        { label: 'Grasa', v: totals.fat, t: targets.fatG, color: 'var(--fat)' }
    ];
    const over = remaining < 0;
    return (
        <Card>
            <div className="flex items-center gap-5">
                <Ring value={totals.kcal} max={budget} label={`${fmt(totals.kcal)} de ${fmt(budget)} kcal consumidas`}>
                    <div>
                        <p className={`text-2xl font-bold leading-none ${over ? 'text-bad' : ''}`} data-testid="kcal-remaining">
                            {fmt(Math.abs(remaining))}
                        </p>
                        <p className="mt-1 text-xs text-muted">{over ? 'kcal de más' : 'kcal restantes'}</p>
                    </div>
                </Ring>
                <dl className="grid flex-1 gap-2 text-sm">
                    <div>
                        <dt className="text-xs text-muted">Objetivo</dt>
                        <dd className="font-semibold">{fmt(targets.calories)} kcal</dd>
                    </div>
                    <div>
                        <dt className="text-xs text-muted">Consumidas</dt>
                        <dd className="font-semibold" data-testid="kcal-consumed">
                            {fmt(totals.kcal)} kcal
                        </dd>
                    </div>
                    <div>
                        <dt className="flex items-center gap-1 text-xs text-muted">
                            <Flame className="h-3.5 w-3.5" aria-hidden /> Ejercicio
                        </dt>
                        <dd className="font-semibold">
                            {fmt(burned)} kcal{' '}
                            {burned > 0 && !state.settings.addExerciseCalories && <span className="text-xs font-normal text-muted">(no sumadas)</span>}
                        </dd>
                    </div>
                </dl>
            </div>
            <div className="mt-4 grid gap-3">
                {macros.map((m) => (
                    <div key={m.label}>
                        <div className="mb-1 flex justify-between text-xs">
                            <span className="flex items-center gap-1.5 font-medium">
                                <span className="h-2 w-2 rounded-full" style={{ background: m.color }} aria-hidden />
                                {m.label}
                            </span>
                            <span className="text-muted">
                                <span className="font-semibold text-fg">{fmt(m.v)}</span> / {fmt(m.t)} g
                            </span>
                        </div>
                        <ProgressBar value={m.v} max={m.t} color={m.color} label={m.label} />
                    </div>
                ))}
            </div>
        </Card>
    );
}

export function WaterCard({ state, date }) {
    const commit = useCommit();
    const targets = targetsOn(state, date);
    const ml = state.water[date] ?? 0;
    const goal = targets?.waterMl ?? 2000;
    const glasses = Math.ceil(goal / 250);
    const filled = Math.floor(ml / 250);
    const change = (delta) => commit((s) => setWater(s, date, Math.max(0, ml + delta)));
    return (
        <Card>
            <div className="flex items-center justify-between gap-3">
                <div>
                    <h2 className="flex items-center gap-1.5 font-semibold">
                        <Droplet className="h-4 w-4 text-protein" aria-hidden /> Agua
                    </h2>
                    <p className="text-sm text-muted" data-testid="water-amount">
                        <span className="font-semibold text-fg">{fmt(ml / 1000, 2)} L</span> de {fmt(goal / 1000, 1)} L
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <WaterReminderButton goalMl={goal} />
                    <Button variant="outline" size="icon" onClick={() => change(-250)} disabled={ml <= 0} aria-label="Quitar un vaso (250 ml)">
                        <Minus className="h-4 w-4" />
                    </Button>
                    <Button size="icon" onClick={() => change(250)} aria-label="Añadir un vaso (250 ml)">
                        <Plus className="h-4 w-4" />
                    </Button>
                </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5" aria-hidden>
                {Array.from({ length: Math.max(glasses, filled) }, (_, i) => (
                    <span key={i} className={`h-6 w-4 rounded-b-md rounded-t-sm border-2 ${i < filled ? 'border-protein bg-protein' : 'border-border'}`} />
                ))}
            </div>
        </Card>
    );
}
