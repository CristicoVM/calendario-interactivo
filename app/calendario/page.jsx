'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, CircleCheck, Dumbbell, Scale, Utensils } from 'lucide-react';
import { useAppState } from '../../lib/store.js';
import { WEEKDAY_SHORT, formatLong, fromISODate, monthGrid, monthName, todayISO } from '../../lib/dates.js';
import { calorieStatus, sumEntries } from '../../lib/nutrition.js';
import { targetsOn } from '../../lib/state.js';
import { useApp } from '../../components/app-context.jsx';
import { PageHeader } from '../../components/app-shell.jsx';
import { workoutTitle } from '../../components/workout/workout-card.jsx';
import { Button, Card, cx, fmt } from '../../components/ui.jsx';

const STATUS = {
    good: { bar: 'bg-primary', text: 'Dentro del objetivo', Icon: CircleCheck, cls: 'text-primary' },
    under: { bar: 'bg-warn', text: 'Por debajo del objetivo', Icon: ArrowDown, cls: 'text-warn' },
    over: { bar: 'bg-bad', text: 'Por encima del objetivo', Icon: ArrowUp, cls: 'text-bad' }
};

export default function CalendarPage() {
    const state = useAppState();
    const { date, setDate } = useApp();
    const router = useRouter();
    const [cursor, setCursor] = useState(() => {
        const d = fromISODate(date);
        return { y: d.getFullYear(), m: d.getMonth() };
    });
    const [selected, setSelected] = useState(date);
    const today = todayISO();

    const byDay = useMemo(() => {
        const map = {};
        for (const m of state.meals) (map[m.date] ??= { meals: [], workouts: [] }).meals.push(m);
        for (const w of state.workouts) (map[w.date] ??= { meals: [], workouts: [] }).workouts.push(w);
        return map;
    }, [state.meals, state.workouts]);
    const weightDates = useMemo(() => new Set(state.weights.map((w) => w.date)), [state.weights]);

    const info = (iso) => {
        const d = byDay[iso];
        const kcal = d ? sumEntries(d.meals).kcal : 0;
        const target = targetsOn(state, iso)?.calories;
        return { kcal, target, status: d?.meals.length ? calorieStatus(kcal, target) : 'empty', workouts: d?.workouts ?? [], meals: d?.meals ?? [] };
    };

    const weeks = monthGrid(cursor.y, cursor.m);
    const monthDays = weeks.flat().filter(Boolean);
    const monthInfo = monthDays.map(info);
    const move = (delta) =>
        setCursor(({ y, m }) => {
            const nm = m + delta;
            return { y: y + Math.floor(nm / 12), m: ((nm % 12) + 12) % 12 };
        });

    const sel = info(selected);
    const selTotals = sumEntries(sel.meals);
    const weight = state.weights.find((w) => w.date === selected);
    const go = (path) => {
        setDate(selected);
        router.push(path);
    };

    return (
        <>
            <PageHeader title="Calendario" subtitle="Tu constancia de un vistazo" />
            <Card className="mb-4 p-3">
                <div className="mb-3 flex items-center justify-between">
                    <Button variant="ghost" size="icon" onClick={() => move(-1)} aria-label="Mes anterior">
                        <ChevronLeft className="h-5 w-5" />
                    </Button>
                    <h2 className="text-base font-semibold capitalize" aria-live="polite">
                        {monthName(cursor.m)} {cursor.y}
                    </h2>
                    <Button variant="ghost" size="icon" onClick={() => move(1)} aria-label="Mes siguiente">
                        <ChevronRight className="h-5 w-5" />
                    </Button>
                </div>
                <div role="grid" aria-label={`Calendario de ${monthName(cursor.m)} ${cursor.y}`}>
                    <div role="row" className="mb-1 grid grid-cols-7 text-center text-xs font-medium text-muted">
                        {WEEKDAY_SHORT.map((d) => (
                            <span role="columnheader" key={d}>
                                {d}
                            </span>
                        ))}
                    </div>
                    {weeks.map((week, wi) => (
                        <div role="row" key={wi} className="grid grid-cols-7 gap-1">
                            {week.map((iso, di) => {
                                if (!iso) return <span role="gridcell" key={di} />;
                                const d = info(iso);
                                const isSel = iso === selected;
                                const st = STATUS[d.status];
                                const label = [
                                    formatLong(iso),
                                    d.meals.length ? `${fmt(d.kcal)} de ${fmt(d.target)} kcal, ${st.text.toLowerCase()}` : 'sin comidas',
                                    d.workouts.length ? `${d.workouts.length} entrenamiento${d.workouts.length > 1 ? 's' : ''}` : null,
                                    weightDates.has(iso) ? 'peso registrado' : null
                                ]
                                    .filter(Boolean)
                                    .join(', ');
                                return (
                                    <div role="gridcell" key={iso}>
                                        <button
                                            type="button"
                                            onClick={() => setSelected(iso)}
                                            aria-label={label}
                                            aria-pressed={isSel}
                                            className={cx(
                                                'flex h-14 w-full flex-col items-center justify-between rounded-xl border px-0.5 py-1.5 transition',
                                                isSel ? 'border-primary bg-primary-soft' : 'border-transparent hover:bg-surface-2',
                                                iso > today && 'opacity-50'
                                            )}
                                        >
                                            <span className={cx('grid h-6 w-6 place-items-center rounded-full text-sm', iso === today && 'bg-fg font-bold text-bg')}>{Number(iso.slice(8))}</span>
                                            <span className="flex h-3 items-center gap-0.5" aria-hidden>
                                                {st && <span className={cx('h-1.5 w-4 rounded-full', st.bar)} />}
                                                {d.workouts.length > 0 && <Dumbbell className="h-3 w-3 text-fg" />}
                                            </span>
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                    ))}
                </div>
                <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-border pt-3 text-xs text-muted">
                    <li className="flex items-center gap-1.5">
                        <span className="h-1.5 w-4 rounded-full bg-primary" /> Dentro (±10 %)
                    </li>
                    <li className="flex items-center gap-1.5">
                        <span className="h-1.5 w-4 rounded-full bg-warn" /> Por debajo
                    </li>
                    <li className="flex items-center gap-1.5">
                        <span className="h-1.5 w-4 rounded-full bg-bad" /> Por encima
                    </li>
                    <li className="flex items-center gap-1.5">
                        <Dumbbell className="h-3 w-3" /> Entrenamiento
                    </li>
                </ul>
            </Card>

            <dl className="mb-4 grid grid-cols-3 gap-2 text-center">
                {[
                    ['Días con registro', monthInfo.filter((d) => d.meals.length).length],
                    ['En objetivo', monthInfo.filter((d) => d.status === 'good').length],
                    ['Entrenamientos', monthInfo.reduce((s, d) => s + d.workouts.length, 0)]
                ].map(([k, v]) => (
                    <div key={k} className="card p-2">
                        <dd className="text-lg font-bold">{v}</dd>
                        <dt className="text-xs text-muted">{k}</dt>
                    </div>
                ))}
            </dl>

            <Card aria-live="polite" data-testid="day-detail">
                <h2 className="mb-3 font-semibold first-letter:uppercase">{formatLong(selected)}</h2>
                <div className="grid gap-3 text-sm">
                    <div className="flex items-start gap-3">
                        <Utensils className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />
                        {sel.meals.length ? (
                            <div>
                                <p>
                                    <span className="font-semibold">{fmt(sel.kcal)} kcal</span> de {fmt(sel.target)} · {sel.meals.length} {sel.meals.length === 1 ? 'alimento' : 'alimentos'}
                                </p>
                                <p className={cx('flex items-center gap-1 text-xs', STATUS[sel.status].cls)}>
                                    {(() => {
                                        const I = STATUS[sel.status].Icon;
                                        return <I className="h-3.5 w-3.5" aria-hidden />;
                                    })()}
                                    {STATUS[sel.status].text}
                                </p>
                                <p className="text-xs text-muted">
                                    P {fmt(selTotals.protein)} g · C {fmt(selTotals.carbs)} g · G {fmt(selTotals.fat)} g
                                </p>
                            </div>
                        ) : (
                            <p className="text-muted">Sin comidas registradas</p>
                        )}
                    </div>
                    <div className="flex items-start gap-3">
                        <Dumbbell className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />
                        {sel.workouts.length ? (
                            <ul>
                                {sel.workouts.map((w) => (
                                    <li key={w.id}>
                                        <span className="font-semibold">{workoutTitle(w)}</span> · {w.durationMin} min · {fmt(w.kcal)} kcal
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="text-muted">Sin entrenamientos</p>
                        )}
                    </div>
                    {weight && (
                        <div className="flex items-center gap-3">
                            <Scale className="h-4 w-4 shrink-0 text-muted" aria-hidden />
                            <p>
                                Peso: <span className="font-semibold">{fmt(weight.kg, 1)} kg</span>
                            </p>
                        </div>
                    )}
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2">
                    <Button variant="secondary" onClick={() => go('/comidas')}>
                        Ver comidas
                    </Button>
                    <Button variant="secondary" onClick={() => go('/entrenos')}>
                        Ver entrenos
                    </Button>
                </div>
            </Card>
        </>
    );
}
