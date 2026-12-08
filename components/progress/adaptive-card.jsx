'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Activity, ChevronRight, Gauge } from 'lucide-react';
import { ADAPTIVE_REQUIREMENTS, adaptiveSettingsPatch, adaptiveTargets, estimateExpenditure, shouldSuggestAdjust } from '../../lib/adaptive.js';
import { targetsOn, updateSettings } from '../../lib/state.js';
import { formatShort, todayISO } from '../../lib/dates.js';
import { useCommit } from '../app-context.jsx';
import { Alert, Badge, Button, Card, ProgressBar, SectionTitle, Sheet, fmt } from '../ui.jsx';

const CONFIDENCE_TONE = { alta: 'good', media: 'primary', baja: 'warn' };

export function useExpenditure(state) {
    const today = todayISO();
    return useMemo(() => estimateExpenditure(state, today), [state, today]);
}

/** Tarjeta completa (Progreso → Peso). */
export function AdaptiveCard({ state }) {
    const est = useExpenditure(state);
    const [open, setOpen] = useState(false);
    const applied = state.settings.adaptive;
    const suggest = shouldSuggestAdjust(state, est);

    return (
        <Card data-testid="adaptive-card">
            <SectionTitle action={est.status === 'ok' && <Badge tone={CONFIDENCE_TONE[est.confidence]}>Confianza {est.confidence}</Badge>}>
                <span className="flex items-center gap-2">
                    <Gauge className="h-5 w-5 text-primary" aria-hidden /> Tu gasto real
                </span>
            </SectionTitle>

            {est.status === 'ok' && (
                <>
                    <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
                        <p className="text-3xl font-bold" data-testid="adaptive-observed">
                            {fmt(est.observed)} <span className="text-base font-semibold">kcal/día</span>
                        </p>
                        {est.margin != null && <p className="pb-1 text-sm text-muted">± {fmt(est.margin)} kcal</p>}
                    </div>
                    <p className="mt-2 text-sm text-muted">
                        En las últimas 4 semanas has comido de media <strong className="text-fg">{fmt(est.avgIntake)} kcal</strong> y tu peso ha{' '}
                        {Math.abs(est.trendKgPerWeek) < 0.05 ? (
                            <>
                                <strong className="text-fg">estado estable</strong>.
                            </>
                        ) : (
                            <>
                                {est.trendKgPerWeek < 0 ? 'bajado' : 'subido'} <strong className="text-fg">{fmt(Math.abs(est.trendKgPerWeek), 2)} kg/semana</strong>.
                            </>
                        )}{' '}
                        Con esos datos tu cuerpo gasta unas {fmt(est.observed)} kcal al día.
                    </p>
                    <dl className="mt-4 grid grid-cols-2 gap-2 text-center">
                        <div className="rounded-xl bg-surface-2 p-2">
                            <dd className="font-bold">{fmt(est.formula)} kcal</dd>
                            <dt className="text-xs text-muted">Estimación por fórmula</dt>
                        </div>
                        <div className="rounded-xl bg-primary-soft p-2">
                            <dd className="font-bold">
                                {est.diff > 0 ? '+' : ''}
                                {fmt(est.diff)} kcal
                            </dd>
                            <dt className="text-xs text-muted">Diferencia medida</dt>
                        </div>
                    </dl>
                    {applied && (
                        <p className="mt-3 text-xs text-muted">
                            Tus objetivos usan el gasto medido ({fmt(applied.tdee)} kcal) desde el {formatShort(applied.appliedOn)}.
                        </p>
                    )}
                    {suggest ? (
                        <Button className="mt-4 w-full" onClick={() => setOpen(true)}>
                            Ajustar mis objetivos a mi gasto real
                        </Button>
                    ) : (
                        est.confidence === 'baja' && (
                            <p className="mt-3 text-xs text-muted">Con confianza baja no proponemos cambios: sigue registrando y pesándote unos días más.</p>
                        )
                    )}
                </>
            )}

            {est.status === 'insufficient' && <Progress est={est} />}

            {est.status === 'incoherent' && (
                <Alert tone="warn" title="Los datos no cuadran">
                    Con lo que has registrado saldría un gasto de {fmt(est.observed)} kcal/día, que no es realista. Lo más habitual es que falten comidas por apuntar. Registra todo lo que comes durante unos días y la estimación se corregirá sola.
                </Alert>
            )}

            <details className="mt-4 text-xs text-muted">
                <summary className="cursor-pointer font-medium text-fg">¿Cómo se calcula?</summary>
                <p className="mt-2">
                    Las fórmulas estiman tu gasto a partir de tu edad, peso, altura y actividad, pero pueden fallar un 10–20 % para una persona concreta. NutriFit lo mide con tus propios datos:
                    gasto = calorías medias registradas − cambio de peso × 7700 kcal/kg. El cambio de peso se calcula con la tendencia de todas tus pesadas (no con dos pesadas sueltas) para
                    filtrar las oscilaciones de agua. Se ignoran los días con muy pocas calorías registradas, porque suelen estar incompletos. Es una estimación: si cambias mucho tu actividad, tarda unas semanas en reflejarlo.
                </p>
            </details>

            <ApplySheet open={open} onClose={() => setOpen(false)} state={state} est={est} />
        </Card>
    );
}

function Progress({ est }) {
    const req = ADAPTIVE_REQUIREMENTS;
    return (
        <div className="grid gap-3">
            <p className="text-sm text-muted">
                Con unas semanas de datos calcularemos cuánto gastas de verdad, en lugar de fiarnos solo de la fórmula ({fmt(est.formula)} kcal). Necesitamos:
            </p>
            <div className="grid gap-1">
                <div className="flex justify-between text-xs">
                    <span>Días con las comidas completas</span>
                    <span className="font-medium" data-testid="adaptive-days">
                        {Math.min(est.loggedDays, req.loggedDays)}/{req.loggedDays}
                    </span>
                </div>
                <ProgressBar value={est.loggedDays} max={req.loggedDays} label="Días registrados" />
            </div>
            <div className="grid gap-1">
                <div className="flex justify-between text-xs">
                    <span>Pesadas (repartidas en al menos {req.weightSpanDays} días)</span>
                    <span className="font-medium">
                        {Math.min(est.weighIns, req.weighIns)}/{req.weighIns}
                    </span>
                </div>
                <ProgressBar value={Math.min(est.weighIns, req.weighIns)} max={req.weighIns} label="Pesadas" />
                {est.weighIns >= req.weighIns && est.weightSpanDays < req.weightSpanDays && (
                    <p className="text-xs text-muted">Ya tienes suficientes pesadas; falta que abarquen al menos {req.weightSpanDays} días.</p>
                )}
            </div>
            {est.excludedDays > 0 && <p className="text-xs text-muted">{est.excludedDays} día(s) con muy pocas calorías registradas no se cuentan (parecen incompletos).</p>}
        </div>
    );
}

function ApplySheet({ open, onClose, state, est }) {
    const commit = useCommit();
    const today = todayISO();
    if (!open) return null;
    const next = adaptiveTargets(state, today, est);
    const current = targetsOn(state, today);
    if (!next || !current) return null;
    const rows = [
        ['Calorías', current.calories, next.calories, 'kcal'],
        ['Proteína', current.proteinG, next.proteinG, 'g'],
        ['Carbohidratos', current.carbsG, next.carbsG, 'g'],
        ['Grasa', current.fatG, next.fatG, 'g']
    ];
    return (
        <Sheet
            open={open}
            onClose={onClose}
            title="Ajustar a tu gasto real"
            size="sm"
            footer={
                <div className="flex gap-2">
                    <Button variant="outline" className="flex-1" onClick={onClose}>
                        Cancelar
                    </Button>
                    <Button
                        className="flex-1"
                        data-autofocus
                        onClick={() => commit((s) => updateSettings(s, adaptiveSettingsPatch(next, est, today)), 'Objetivos ajustados a tu gasto real') && onClose()}
                    >
                        Aplicar
                    </Button>
                </div>
            }
        >
            <p className="mb-3 text-sm text-muted">
                Mantenemos tu objetivo y ritmo, pero partiendo de {fmt(est.observed)} kcal en lugar de {fmt(est.formula)} kcal. Podrás volver a los valores calculados en Ajustes → Objetivos → Restablecer.
            </p>
            <table className="w-full text-sm">
                <thead>
                    <tr className="text-left text-xs text-muted">
                        <th className="py-1 font-medium">Objetivo diario</th>
                        <th className="py-1 text-right font-medium">Ahora</th>
                        <th className="py-1 text-right font-medium">Nuevo</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map(([label, a, b, unit]) => (
                        <tr key={label} className="border-t border-border">
                            <td className="py-2">{label}</td>
                            <td className="py-2 text-right text-muted">
                                {fmt(a)} {unit}
                            </td>
                            <td className="py-2 text-right font-semibold">
                                {fmt(b)} {unit}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
            {next.warnings?.length > 0 && (
                <Alert tone="warn" className="mt-3">
                    {next.warnings[0]}
                </Alert>
            )}
        </Sheet>
    );
}

/** Aviso compacto para la pantalla Hoy cuando hay un ajuste recomendable. */
export function AdaptiveNudge({ state }) {
    const est = useExpenditure(state);
    if (!shouldSuggestAdjust(state, est)) return null;
    return (
        <Link href="/progreso?tab=peso" className="card flex items-center gap-3 p-4 hover:bg-surface-2" data-testid="adaptive-nudge">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary-soft text-primary">
                <Activity className="h-5 w-5" aria-hidden />
            </span>
            <span className="min-w-0 flex-1 text-sm">
                <span className="block font-semibold">Hemos medido tu gasto real: {fmt(est.observed)} kcal/día</span>
                <span className="block text-muted">
                    Gastas unas {fmt(Math.abs(est.diff))} kcal {est.diff < 0 ? 'menos' : 'más'} de lo que estimaba la fórmula. Revisa tus objetivos.
                </span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden />
        </Link>
    );
}
