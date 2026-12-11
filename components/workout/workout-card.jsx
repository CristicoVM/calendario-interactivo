'use client';

import { Bike, Dumbbell, Flame, Footprints, HeartPulse, Repeat } from 'lucide-react';
import { getActivity, workoutTypeLabel, workoutVolume } from '../../lib/training.js';
import { formatShort } from '../../lib/dates.js';
import { Button, fmt } from '../ui.jsx';

const ICON = { strength: Dumbbell, cardio: Footprints, sport: HeartPulse, mobility: Bike };

export function workoutTitle(w) {
    return w.title || (w.type === 'strength' ? 'Fuerza' : getActivity(w.activityId)?.name ?? workoutTypeLabel(w.type));
}

export function WorkoutCard({ w, onOpen, onRepeat, showDate }) {
    const Icon = ICON[w.type] ?? Dumbbell;
    const v = workoutVolume(w);
    const details =
        w.type === 'strength'
            ? `${w.exercises?.length ?? 0} ejercicios · ${v.sets} series${v.tonnage ? ` · ${fmt(v.tonnage)} kg` : ''}`
            : [getActivity(w.activityId)?.name, w.distanceKm ? `${fmt(w.distanceKm, 1)} km` : null].filter(Boolean).join(' · ');
    return (
        <div className="flex items-center gap-3 rounded-[20px] bg-surface p-3 shadow-[var(--shadow-card)]">
            <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-label={`Abrir ${workoutTitle(w)}`}>
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
                    <Icon className="h-5 w-5" aria-hidden />
                </span>
                <span className="min-w-0">
                    <span className="block truncate font-semibold">
                        {showDate && <span className="font-normal text-muted">{formatShort(w.date)} · </span>}
                        {workoutTitle(w)}
                    </span>
                    <span className="block truncate text-xs text-muted">
                        {w.durationMin} min{w.rpe ? ` · RPE ${w.rpe}` : ''} · {details}
                    </span>
                    <span className="mt-0.5 flex items-center gap-1 text-xs text-muted">
                        <Flame className="h-3 w-3" aria-hidden /> {fmt(w.kcal)} kcal
                    </span>
                </span>
            </button>
            {onRepeat && (
                <Button variant="ghost" size="icon" onClick={onRepeat} aria-label={`Repetir ${workoutTitle(w)} en el día seleccionado`}>
                    <Repeat className="h-4 w-4" />
                </Button>
            )}
        </div>
    );
}
