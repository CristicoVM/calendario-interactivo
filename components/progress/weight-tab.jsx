'use client';

import { useState } from 'react';
import { Scale, Trash2 } from 'lucide-react';
import { addDays, diffDays, formatShort, todayISO, formatLong } from '../../lib/dates.js';
import { bmiCategory, calcBMI, movingAverage, weightTrendPerWeek } from '../../lib/nutrition.js';
import { deleteWeight } from '../../lib/state.js';
import { useCommit } from '../app-context.jsx';
import { LineChart } from '../charts.jsx';
import { WeightSheet } from '../weight-sheet.jsx';
import { Badge, Button, Card, EmptyState, Segmented, SectionTitle, fmt, useConfirm } from '../ui.jsx';
import { AdaptiveCard } from './adaptive-card.jsx';

export function WeightTab({ state }) {
    const commit = useCommit();
    const confirm = useConfirm();
    const [range, setRange] = useState(90);
    const [open, setOpen] = useState(false);
    const today = todayISO();
    const start = addDays(today, -(range - 1));
    const all = [...state.weights].sort((a, b) => a.date.localeCompare(b.date));
    const withAvg = movingAverage(all.map((w) => ({ date: w.date, value: w.kg })), 7);
    const inRange = withAvg.filter((p) => p.date >= start);
    const current = all.at(-1);
    const trend = weightTrendPerWeek(inRange, diffDays);
    const bmi = current ? calcBMI(current.kg, state.profile.heightCm) : null;
    const change = inRange.length >= 2 ? inRange.at(-1).value - inRange[0].value : null;
    const goal = state.profile.goal;
    const trendTone = trend == null ? 'neutral' : goal === 'lose' ? (trend < -0.05 ? 'good' : 'warn') : goal === 'gain' ? (trend > 0.05 ? 'good' : 'warn') : Math.abs(trend) < 0.2 ? 'good' : 'warn';

    return (
        <div className="grid gap-4">
            <Card>
                <div className="flex items-start justify-between gap-3">
                    <div>
                        <p className="text-sm text-muted">Peso actual</p>
                        <p className="text-3xl font-bold">{current ? `${fmt(current.kg, 1)} kg` : '–'}</p>
                        {current && <p className="text-xs text-muted">{formatLong(current.date)}</p>}
                    </div>
                    <Button onClick={() => setOpen(true)}>
                        <Scale className="h-4 w-4" aria-hidden /> Registrar
                    </Button>
                </div>
                <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl bg-surface-2 p-2">
                        <dd className="font-bold">{change == null ? '–' : `${change > 0 ? '+' : ''}${fmt(change, 1)} kg`}</dd>
                        <dt className="text-xs text-muted">Cambio ({range} d)</dt>
                    </div>
                    <div className="rounded-xl bg-surface-2 p-2">
                        <dd className="font-bold">{trend == null ? '–' : `${trend > 0 ? '+' : ''}${fmt(trend, 2)} kg`}</dd>
                        <dt className="text-xs text-muted">Ritmo semanal</dt>
                    </div>
                    <div className="rounded-xl bg-surface-2 p-2">
                        <dd className="font-bold">{bmi ? fmt(bmi, 1) : '–'}</dd>
                        <dt className="text-xs text-muted">IMC {bmi ? `· ${bmiCategory(bmi)}` : ''}</dt>
                    </div>
                </dl>
                {trend != null && (
                    <p className="mt-3 text-sm">
                        <Badge tone={trendTone}>{trendTone === 'good' ? 'En línea con tu objetivo' : 'Revisa tu objetivo'}</Badge>{' '}
                        <span className="text-muted">
                            Objetivo: {goal === 'maintain' ? 'mantener' : `${goal === 'lose' ? '−' : '+'}${fmt(state.profile.rateKgPerWeek, 2)} kg/semana`}
                        </span>
                    </p>
                )}
            </Card>

            <AdaptiveCard state={state} />

            <Card>
                <SectionTitle
                    action={
                        <Segmented
                            label="Periodo"
                            size="sm"
                            value={range}
                            onChange={setRange}
                            options={[
                                { value: 30, label: '30 d' },
                                { value: 90, label: '90 d' },
                                { value: 365, label: '1 año' }
                            ]}
                            className="w-48"
                        />
                    }
                >
                    Evolución
                </SectionTitle>
                {inRange.length >= 2 ? (
                    <>
                        <LineChart
                            points={inRange.map((p) => ({ x: diffDays(start, p.date), label: formatShort(p.date), value: p.value, avg: p.avg }))}
                            unit="kg"
                            showAvg
                            caption="Evolución del peso"
                        />
                        <ul className="mt-2 flex gap-4 text-xs text-muted">
                            <li className="flex items-center gap-1.5">
                                <span className="h-0.5 w-4 bg-protein" aria-hidden /> Peso registrado
                            </li>
                            <li className="flex items-center gap-1.5">
                                <span className="h-0.5 w-4 bg-fg opacity-50" aria-hidden /> Media de 7 registros
                            </li>
                        </ul>
                    </>
                ) : (
                    <EmptyState icon={Scale} title="Aún no hay suficientes datos">
                        Registra tu peso al menos dos veces para ver la evolución.
                    </EmptyState>
                )}
            </Card>

            {all.length > 0 && (
                <Card>
                    <SectionTitle>Registros</SectionTitle>
                    <ul className="divide-y divide-border">
                        {[...all]
                            .reverse()
                            .slice(0, 30)
                            .map((w) => (
                                <li key={w.date} className="flex items-center justify-between py-2 text-sm">
                                    <span className="text-muted">{formatLong(w.date)}</span>
                                    <span className="flex items-center gap-2">
                                        <span className="font-semibold">{fmt(w.kg, 1)} kg</span>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            aria-label={`Eliminar registro del ${formatShort(w.date)}`}
                                            disabled={all.length === 1}
                                            onClick={async () => {
                                                if (await confirm({ title: 'Eliminar registro', message: `¿Eliminar el peso del ${formatLong(w.date)}?`, confirmLabel: 'Eliminar', danger: true })) {
                                                    commit((s) => deleteWeight(s, w.date), 'Registro eliminado');
                                                }
                                            }}
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </Button>
                                    </span>
                                </li>
                            ))}
                    </ul>
                </Card>
            )}
            <WeightSheet open={open} onClose={() => setOpen(false)} state={state} date={today} />
        </div>
    );
}
