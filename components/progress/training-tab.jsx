'use client';

import { useMemo, useRef, useState } from 'react';
import { CircleCheck, Dumbbell, Info, Sparkles, TriangleAlert } from 'lucide-react';
import { addDays, diffDays, formatShort, startOfWeek, todayISO, formatLong } from '../../lib/dates.js';
import { analyzeTraining, exerciseHistory, MUSCLES, MAJOR_MUSCLES, workoutVolume } from '../../lib/training.js';
import { buildAnalysisInput } from '../../lib/analysis-input.js';
import { saveAnalysis } from '../../lib/state.js';
import { postJSON } from '../../lib/image.js';
import { useApp, useCommit } from '../app-context.jsx';
import { BarChart, LineChart, RangeBars } from '../charts.jsx';
import { Alert, Badge, Button, Card, EmptyState, SectionTitle, cx, fmt } from '../ui.jsx';

const LEVEL = {
    positive: { Icon: CircleCheck, cls: 'text-good', label: 'Bien' },
    warning: { Icon: TriangleAlert, cls: 'text-warn', label: 'Atención' },
    info: { Icon: Info, cls: 'text-muted', label: 'Info' }
};

export function TrainingTab({ state }) {
    const today = todayISO();
    const a = useMemo(() => analyzeTraining(state.workouts, today, 28), [state.workouts, today]);
    const history = useMemo(() => exerciseHistory(state.workouts), [state.workouts]);
    const exOptions = Object.entries(history)
        .filter(([, h]) => h.points.length >= 2)
        .sort((x, y) => y[1].points.length - x[1].points.length);
    const [exKey, setExKey] = useState(null);
    const selectedKey = exKey ?? exOptions[0]?.[0];

    // Volumen de las últimas 8 semanas
    const weeks = useMemo(() => {
        const first = addDays(startOfWeek(today), -7 * 7);
        return Array.from({ length: 8 }, (_, i) => {
            const ws = addDays(first, i * 7);
            const we = addDays(ws, 6);
            const ww = state.workouts.filter((w) => w.date >= ws && w.date <= we);
            const sets = ww.reduce((s, w) => s + workoutVolume(w).sets, 0);
            const minutes = ww.reduce((s, w) => s + w.durationMin, 0);
            return {
                key: ws,
                label: formatShort(ws),
                value: sets,
                tooltip: (
                    <>
                        <p className="font-semibold">Semana del {formatShort(ws)}</p>
                        <p>
                            {ww.length} sesiones · {sets} series
                        </p>
                        <p className="text-muted">{minutes} min en total</p>
                    </>
                )
            };
        });
    }, [state.workouts, today]);

    if (!state.workouts.length) {
        return (
            <Card>
                <EmptyState icon={Dumbbell} title="Aún no hay entrenamientos">
                    Registra tus sesiones en «Entrenos» para ver tu volumen, tu progresión de fuerza y un análisis personalizado.
                </EmptyState>
            </Card>
        );
    }

    const muscleRows = [...new Set([...MAJOR_MUSCLES, ...Object.keys(a.weeklySets)])].map((m) => ({ key: m, label: MUSCLES[m], value: Math.round((a.weeklySets[m] ?? 0) * 10) / 10 }));
    const sel = selectedKey ? history[selectedKey] : null;

    return (
        <div className="grid gap-4">
            <Card>
                <SectionTitle>Últimas 4 semanas</SectionTitle>
                <dl className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
                    {[
                        ['Sesiones/semana', fmt(a.sessionsPerWeek, 1)],
                        ['RPE medio', a.avgRpe ? fmt(a.avgRpe, 1) : '–'],
                        ['Cardio/semana', `${fmt(a.aerobicPerWeek)} min`],
                        ['Tonelaje total', `${fmt(a.tonnage / 1000, 1)} t`]
                    ].map(([k, v]) => (
                        <div key={k} className="rounded-xl bg-surface-2 p-2">
                            <dd className="text-lg font-bold">{v}</dd>
                            <dt className="text-xs text-muted">{k}</dt>
                        </div>
                    ))}
                </dl>
            </Card>

            <Card>
                <SectionTitle>Análisis automático</SectionTitle>
                <ul className="grid gap-3" data-testid="rule-findings">
                    {a.findings.map((f) => {
                        const { Icon, cls, label } = LEVEL[f.level];
                        return (
                            <li key={f.title} className="flex gap-3">
                                <Icon className={cx('mt-0.5 h-5 w-5 shrink-0', cls)} aria-label={label} />
                                <div>
                                    <p className="text-sm font-semibold">{f.title}</p>
                                    <p className="text-sm text-muted">{f.detail}</p>
                                </div>
                            </li>
                        );
                    })}
                </ul>
                <p className="mt-4 text-xs text-muted">Basado en reglas reconocidas (frecuencia, 10–20 series semanales por músculo, equilibrio empuje/tirón, progresión de cargas y 150 min/semana de actividad aeróbica).</p>
            </Card>

            <AIAnalysisCard state={state} />

            <Card>
                <SectionTitle>Series por semana</SectionTitle>
                <BarChart data={weeks} unit="series" caption="Series de fuerza completadas por semana" />
            </Card>

            <Card>
                <SectionTitle>Series semanales por músculo</SectionTitle>
                <RangeBars rows={muscleRows} refMin={10} refMax={20} />
                <p className="mt-3 flex items-center gap-2 text-xs text-muted">
                    <span className="inline-block h-2.5 w-6 rounded-full bg-good-soft" aria-hidden /> Rango orientativo para hipertrofia: 10–20 series/semana (media de 4 semanas).
                </p>
            </Card>

            {exOptions.length > 0 && sel && (
                <Card>
                    <SectionTitle>Progresión de fuerza</SectionTitle>
                    <label className="sr-only" htmlFor="ex-select">
                        Ejercicio
                    </label>
                    <select id="ex-select" className="input mb-3" value={selectedKey} onChange={(e) => setExKey(e.target.value)}>
                        {exOptions.map(([k, h]) => (
                            <option key={k} value={k}>
                                {h.name} ({h.points.length} sesiones)
                            </option>
                        ))}
                    </select>
                    <LineChart
                        points={sel.points.map((p) => ({ x: diffDays(sel.points[0].date, p.date), label: formatShort(p.date), value: Math.round(p.e1rm * 10) / 10 }))}
                        unit="kg"
                        caption={`1RM estimado de ${sel.name}`}
                        color="var(--carbs)"
                    />
                    <p className="mt-2 text-xs text-muted">1RM estimado (fórmula de Epley) a partir de la mejor serie de cada sesión. Mejor marca: {fmt(Math.max(...sel.points.map((p) => p.e1rm)), 1)} kg.</p>
                </Card>
            )}
        </div>
    );
}

function AIAnalysisCard({ state }) {
    const { ai } = useApp();
    const commit = useCommit();
    const [status, setStatus] = useState('idle');
    const [error, setError] = useState(null);
    const abortRef = useRef(null);
    const latest = state.analyses[0];

    const run = async () => {
        setStatus('loading');
        setError(null);
        abortRef.current = new AbortController();
        try {
            const today = todayISO();
            const input = buildAnalysisInput(state, today, 28);
            const result = await postJSON('/api/ai/training', input, { signal: abortRef.current.signal });
            commit((s) => saveAnalysis(s, { source: 'ai', periodEnd: today, result }), 'Análisis completado');
            setStatus('idle');
        } catch (e) {
            if (e.name === 'AbortError') return;
            setError(e.message);
            setStatus('error');
        }
    };

    return (
        <Card>
            <SectionTitle
                action={
                    ai.configured && (
                        <Button size="sm" onClick={run} loading={status === 'loading'}>
                            {status !== 'loading' && <Sparkles className="h-4 w-4" aria-hidden />}
                            {latest ? 'Actualizar' : 'Analizar'}
                        </Button>
                    )
                }
            >
                Análisis con IA
            </SectionTitle>
            {!ai.loading && !ai.configured && (
                <Alert tone="warn" title="IA no configurada">
                    Para obtener un análisis personalizado de tu entrenamiento y tu nutrición, configura <code>ANTHROPIC_API_KEY</code> en el servidor (ver README). El análisis automático de arriba funciona sin IA.
                </Alert>
            )}
            {status === 'loading' && <p className="text-sm text-muted">Analizando tus últimas 4 semanas de entrenamiento, nutrición y peso… puede tardar hasta un minuto.</p>}
            {error && (
                <Alert tone="bad" title="No se pudo completar el análisis">
                    {error}
                </Alert>
            )}
            {ai.configured && !latest && status === 'idle' && (
                <p className="text-sm text-muted">La IA revisará tus entrenamientos, comidas y peso de las últimas 4 semanas y te dará recomendaciones concretas y un plan para la próxima semana. Solo se envía un resumen numérico, sin tu nombre.</p>
            )}
            {latest && <AnalysisView analysis={latest} />}
        </Card>
    );
}

const PRIORITY = { alta: 'bad', media: 'warn', baja: 'neutral' };

function AnalysisView({ analysis }) {
    const r = analysis.result;
    return (
        <div className="grid gap-4 text-sm" data-testid="ai-analysis">
            <p className="text-xs text-muted">Generado el {formatLong(analysis.createdAt.slice(0, 10))}</p>
            <p>{r.summary}</p>
            {r.strengths?.length > 0 && (
                <div>
                    <h3 className="mb-1 font-semibold">Puntos fuertes</h3>
                    <ul className="list-disc space-y-1 pl-5 text-muted">
                        {r.strengths.map((s) => (
                            <li key={s}>{s}</li>
                        ))}
                    </ul>
                </div>
            )}
            {r.improvements?.length > 0 && (
                <div>
                    <h3 className="mb-1 font-semibold">A mejorar</h3>
                    <ul className="list-disc space-y-1 pl-5 text-muted">
                        {r.improvements.map((s) => (
                            <li key={s}>{s}</li>
                        ))}
                    </ul>
                </div>
            )}
            {r.recommendations?.length > 0 && (
                <div>
                    <h3 className="mb-2 font-semibold">Recomendaciones</h3>
                    <ul className="grid gap-2">
                        {r.recommendations.map((rec) => (
                            <li key={rec.title} className="rounded-xl bg-surface-2 p-3">
                                <p className="flex items-center gap-2 font-medium">
                                    {rec.title} <Badge tone={PRIORITY[rec.priority]}>Prioridad {rec.priority}</Badge>
                                </p>
                                <p className="mt-1 text-muted">{rec.detail}</p>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            {r.nextWeekPlan?.length > 0 && (
                <div>
                    <h3 className="mb-2 font-semibold">Plan para la próxima semana</h3>
                    <ol className="grid gap-1.5">
                        {r.nextWeekPlan.map((d, i) => (
                            <li key={i} className="grid grid-cols-[5.5rem_1fr] gap-2">
                                <span className="font-medium">{d.day}</span>
                                <span>
                                    <span className="font-medium">{d.focus}</span>
                                    {d.details && <span className="block text-muted">{d.details}</span>}
                                </span>
                            </li>
                        ))}
                    </ol>
                </div>
            )}
            {r.nutritionNotes && (
                <div>
                    <h3 className="mb-1 font-semibold">Nutrición</h3>
                    <p className="text-muted">{r.nutritionNotes}</p>
                </div>
            )}
            <p className="text-xs text-muted">Orientación generada por IA a partir de tus registros; no sustituye el consejo de un profesional sanitario.</p>
        </div>
    );
}
