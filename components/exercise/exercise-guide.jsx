'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, Lightbulb, ListOrdered, Plus, Settings2 } from 'lucide-react';
import { getGuide, prescription, variantsOf } from '../../lib/exercise-guide.js';
import { MUSCLES } from '../../lib/training.js';
import { Button, Sheet, cx } from '../ui.jsx';
import { ExerciseViewer } from './exercise-viewer.jsx';

export const ZONE_LABEL = {
    chest: 'Pecho',
    deltFront: 'Deltoides anterior',
    deltSide: 'Deltoides lateral',
    deltRear: 'Deltoides posterior',
    traps: 'Trapecio',
    upperBack: 'Espalda alta (romboides)',
    lats: 'Dorsal ancho',
    lowerBack: 'Zona lumbar',
    biceps: 'Bíceps',
    triceps: 'Tríceps',
    forearms: 'Antebrazo',
    abs: 'Abdominales',
    obliques: 'Oblicuos',
    glutes: 'Glúteos',
    quads: 'Cuádriceps',
    hamstrings: 'Isquiotibiales',
    adductors: 'Aductores',
    calves: 'Gemelos'
};

/** Ficha completa de un ejercicio con sus variantes. */
export function ExerciseGuide({ id, goal, onAdd }) {
    const [current, setCurrent] = useState(id);
    useEffect(() => setCurrent(id), [id]);
    const ex = getGuide(current);
    const variants = variantsOf(id);
    // Si dos variantes usan el mismo material, se muestra el nombre para distinguirlas
    const variantLabel = (v) => (variants.filter((x) => x.equipment === v.equipment).length > 1 ? v.name : v.equipment);
    if (!ex) return null;
    const rx = prescription(ex, goal);

    return (
        <div className="grid gap-4" data-testid="exercise-guide">
            {variants.length > 1 && (
                <div>
                    <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">Variantes</p>
                    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Variantes del ejercicio">
                        {variants.map((v) => (
                            <button
                                key={v.id}
                                type="button"
                                role="radio"
                                aria-checked={v.id === current}
                                onClick={() => setCurrent(v.id)}
                                className={cx(
                                    'rounded-full border px-3 py-1.5 text-xs font-semibold transition',
                                    v.id === current ? 'border-primary bg-primary text-primary-fg' : 'border-border text-muted hover:text-fg'
                                )}
                            >
                                {variantLabel(v)}
                                {variantLabel(v) !== v.name && <span className="sr-only">: {v.name}</span>}
                            </button>
                        ))}
                    </div>
                </div>
            )}

            <div>
                <h3 className="text-lg font-bold leading-tight">{ex.name}</h3>
                <p className="text-sm text-muted">
                    {ex.equipment} · {ex.compound ? 'Multiarticular' : 'Aislamiento'} · {rx.sets} × {rx.reps} · descanso {rx.rest}
                </p>
            </div>

            <ExerciseViewer animKey={ex.anim} primary={ex.primary} secondary={ex.secondary} />

            <div className="flex flex-wrap gap-1.5 text-xs">
                {ex.primary.map((m) => (
                    <span key={m} className="rounded-full bg-[#e0442f]/15 px-2.5 py-1 font-semibold text-[#c2321f] dark:text-[#ff8a78]">
                        {ZONE_LABEL[m]}
                    </span>
                ))}
                {ex.secondary.map((m) => (
                    <span key={m} className="rounded-full bg-surface-2 px-2.5 py-1 font-medium text-muted">
                        {ZONE_LABEL[m]}
                    </span>
                ))}
            </div>

            <section className="rounded-2xl border border-primary/30 bg-primary-soft p-3">
                <h4 className="mb-1 flex items-center gap-2 text-sm font-semibold text-primary">
                    <Settings2 className="h-4 w-4" aria-hidden /> Colocación
                </h4>
                <p className="text-sm">{ex.setup}</p>
            </section>

            <section>
                <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold">
                    <ListOrdered className="h-4 w-4 text-primary" aria-hidden /> Cómo se hace
                </h4>
                <ol className="grid gap-2">
                    {ex.steps.map((s, i) => (
                        <li key={i} className="flex gap-3 text-sm">
                            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-bold">{i + 1}</span>
                            <span className="pt-0.5">{s}</span>
                        </li>
                    ))}
                </ol>
            </section>

            <section>
                <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold">
                    <Lightbulb className="h-4 w-4 text-warn" aria-hidden /> Consejos
                </h4>
                <ul className="grid gap-1.5 text-sm">
                    {ex.tips.map((t, i) => (
                        <li key={i} className="flex gap-2">
                            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-warn" aria-hidden />
                            {t}
                        </li>
                    ))}
                </ul>
            </section>

            <section>
                <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold">
                    <AlertTriangle className="h-4 w-4 text-bad" aria-hidden /> Errores frecuentes
                </h4>
                <ul className="grid gap-1.5 text-sm">
                    {ex.mistakes.map((t, i) => (
                        <li key={i} className="flex gap-2">
                            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-bad" aria-hidden />
                            {t}
                        </li>
                    ))}
                </ul>
            </section>

            <p className="text-xs text-muted">
                Guía orientativa. Si tienes una lesión o dolor, consulta con un profesional antes de hacer el ejercicio. Grupo para el volumen semanal: {MUSCLES[ex.muscle]}.
            </p>

            {onAdd && (
                <Button size="lg" onClick={() => onAdd(ex)}>
                    <Plus className="h-4 w-4" aria-hidden /> Añadir {ex.name.toLowerCase()} al entreno
                </Button>
            )}
        </div>
    );
}

/** Hoja con la ficha de un ejercicio. */
export function ExerciseGuideSheet({ id, onClose, goal, onAdd }) {
    const ex = id ? getGuide(id) : null;
    return (
        <Sheet open={Boolean(ex)} onClose={onClose} title={ex ? 'Técnica del ejercicio' : ''} size="lg">
            {ex && <ExerciseGuide id={id} goal={goal} onAdd={onAdd} />}
        </Sheet>
    );
}
