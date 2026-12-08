'use client';

import { useMemo, useState } from 'react';
import { CircleCheck, TriangleAlert, ArrowDown, ArrowUp } from 'lucide-react';
import { addDays, formatShort, todayISO } from '../../lib/dates.js';
import { calorieStatus, macroEnergySplit } from '../../lib/nutrition.js';
import { targetsOn } from '../../lib/state.js';
import { dailyTotals } from '../../lib/analysis-input.js';
import { BarChart, MacroSplitBar } from '../charts.jsx';
import { Card, EmptyState, ProgressBar, Segmented, SectionTitle, fmt } from '../ui.jsx';
import { Utensils } from 'lucide-react';

const STATUS_COLOR = { good: 'var(--primary)', under: 'var(--warn)', over: 'var(--bad)', empty: 'var(--border)' };

export function NutritionTab({ state }) {
    const [range, setRange] = useState(14);
    const today = todayISO();
    const start = addDays(today, -(range - 1));
    const days = useMemo(() => dailyTotals(state, start, today), [state, start, today]);
    const targets = targetsOn(state, today);
    const logged = days.filter((d) => d.logged);
    const avg = (k) => (logged.length ? logged.reduce((s, d) => s + d[k], 0) / logged.length : 0);
    const averages = { kcal: avg('kcal'), protein: avg('protein'), carbs: avg('carbs'), fat: avg('fat'), fiber: avg('fiber') };
    const statuses = logged.map((d) => calorieStatus(d.kcal, targetsOn(state, d.date)?.calories));
    const count = (s) => statuses.filter((x) => x === s).length;

    const kcalData = days.map((d) => {
        const st = d.logged ? calorieStatus(d.kcal, targetsOn(state, d.date)?.calories) : 'empty';
        return {
            key: d.date,
            label: formatShort(d.date),
            value: Math.round(d.kcal),
            status: st,
            tooltip: (
                <>
                    <p className="font-semibold">{formatShort(d.date)}</p>
                    {d.logged ? (
                        <>
                            <p>{fmt(d.kcal)} kcal</p>
                            <p className="text-muted">
                                P {fmt(d.protein)} · C {fmt(d.carbs)} · G {fmt(d.fat)} g
                            </p>
                            <p className="text-muted">{{ good: 'Dentro del objetivo', under: 'Por debajo', over: 'Por encima' }[st]}</p>
                        </>
                    ) : (
                        <p className="text-muted">Sin registros</p>
                    )}
                </>
            )
        };
    });

    return (
        <div className="grid gap-4">
            <div className="flex justify-end">
                <Segmented
                    label="Periodo"
                    size="sm"
                    value={range}
                    onChange={setRange}
                    options={[
                        { value: 7, label: '7 días' },
                        { value: 14, label: '14 días' },
                        { value: 30, label: '30 días' }
                    ]}
                    className="w-64"
                />
            </div>
            {logged.length === 0 ? (
                <Card>
                    <EmptyState icon={Utensils} title="Sin comidas registradas en este periodo">
                        Cuando registres tus comidas verás aquí tu adherencia y tus medias.
                    </EmptyState>
                </Card>
            ) : (
                <>
                    <Card>
                        <SectionTitle>Calorías diarias</SectionTitle>
                        <BarChart data={kcalData} target={targets?.calories} unit="kcal" caption="Calorías consumidas por día" colorFor={(d) => STATUS_COLOR[d.status]} />
                        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                            <li className="flex items-center gap-1.5">
                                <CircleCheck className="h-3.5 w-3.5 text-primary" aria-hidden /> Dentro (±10 %): <strong>{count('good')}</strong>
                            </li>
                            <li className="flex items-center gap-1.5">
                                <ArrowDown className="h-3.5 w-3.5 text-warn" aria-hidden /> Por debajo: <strong>{count('under')}</strong>
                            </li>
                            <li className="flex items-center gap-1.5">
                                <ArrowUp className="h-3.5 w-3.5 text-bad" aria-hidden /> Por encima: <strong>{count('over')}</strong>
                            </li>
                            <li className="text-muted">
                                Días registrados: {logged.length}/{range}
                            </li>
                        </ul>
                    </Card>

                    <Card>
                        <SectionTitle>Medias por día registrado</SectionTitle>
                        <div className="grid gap-3">
                            {[
                                ['Calorías', averages.kcal, targets?.calories, 'kcal', 'var(--primary)'],
                                ['Proteína', averages.protein, targets?.proteinG, 'g', 'var(--protein)'],
                                ['Carbohidratos', averages.carbs, targets?.carbsG, 'g', 'var(--carbs)'],
                                ['Grasa', averages.fat, targets?.fatG, 'g', 'var(--fat)'],
                                ['Fibra', averages.fiber, targets?.fiberG, 'g', 'var(--muted)']
                            ].map(([label, v, t, u, c]) => (
                                <div key={label}>
                                    <div className="mb-1 flex justify-between text-sm">
                                        <span className="font-medium">{label}</span>
                                        <span className="text-muted">
                                            <span className="font-semibold text-fg">{fmt(v)}</span> / {fmt(t)} {u} ({t ? Math.round((v / t) * 100) : 0} %)
                                        </span>
                                    </div>
                                    <ProgressBar value={v} max={t} color={c} label={label} />
                                </div>
                            ))}
                        </div>
                        {averages.protein < (targets?.proteinG ?? 0) * 0.9 && (
                            <p className="mt-3 flex items-start gap-2 text-sm text-muted">
                                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden />
                                Tu proteína media está por debajo del objetivo. Incluye una fuente de proteína en cada comida (huevos, lácteos, legumbres, carne o pescado).
                            </p>
                        )}
                    </Card>

                    <Card>
                        <SectionTitle>Reparto de energía</SectionTitle>
                        <MacroSplitBar split={macroEnergySplit(averages)} />
                        {targets && (
                            <p className="mt-3 text-xs text-muted">
                                Objetivo: proteína {Math.round(((targets.proteinG * 4) / targets.calories) * 100)} % · carbohidratos {Math.round(((targets.carbsG * 4) / targets.calories) * 100)} % · grasa{' '}
                                {Math.round(((targets.fatG * 9) / targets.calories) * 100)} %
                            </p>
                        )}
                    </Card>
                </>
            )}
        </div>
    );
}
