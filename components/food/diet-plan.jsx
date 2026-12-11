'use client';

import { useRef, useState } from 'react';
import { ChevronDown, ClipboardList, Plus, RefreshCw, ShoppingCart, Sparkles, TriangleAlert } from 'lucide-react';
import { postJSON } from '../../lib/image.js';
import { addMeal, updateSettings } from '../../lib/state.js';
import { DEFAULT_PREFS, DIET_OPTIONS, NOT_FOR, buildDietInput, optionToMeal } from '../../lib/diet.js';
import { useCommit } from '../app-context.jsx';
import { Alert, Button, Card, Field, SectionTitle, Segmented, Sheet, cx, fmt } from '../ui.jsx';

export function DietPlanCard({ state, date }) {
    const commit = useCommit();
    const saved = state.settings?.dietPlan ?? null;
    const [formOpen, setFormOpen] = useState(false);
    const [viewOpen, setViewOpen] = useState(false);

    return (
        <Card className="mb-4" data-testid="diet-plan-card">
            <SectionTitle>
                <span className="flex items-center gap-2">
                    <ClipboardList className="h-4 w-4 text-primary" aria-hidden /> Plan nutricional
                </span>
            </SectionTitle>
            {saved ? (
                <>
                    <p className="text-sm text-muted">{saved.plan.summary}</p>
                    <p className="mt-2 text-xs text-muted">
                        {fmt(saved.plan.dailyTargets.kcal)} kcal · P {fmt(saved.plan.dailyTargets.protein)} g · C {fmt(saved.plan.dailyTargets.carbs)} g · G {fmt(saved.plan.dailyTargets.fat)} g ·{' '}
                        {saved.plan.meals.length} comidas
                    </p>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                        <Button onClick={() => setViewOpen(true)}>Ver mi plan</Button>
                        <Button variant="outline" onClick={() => setFormOpen(true)}>
                            <RefreshCw className="h-4 w-4" aria-hidden /> Hacer otro plan
                        </Button>
                    </div>
                </>
            ) : (
                <>
                    <p className="mb-3 text-sm text-muted">
                        Responde unas preguntas (qué proteínas, verduras y carbohidratos te gustan, si eres vegetariano, cuántas comidas haces…) y la IA te prepara un plan de comidas con tus calorías y macros, con lista de la compra.
                    </p>
                    <Button className="w-full" onClick={() => setFormOpen(true)}>
                        <Sparkles className="h-4 w-4" aria-hidden /> Crear mi plan con IA
                    </Button>
                </>
            )}
            <DietQuestionnaire
                open={formOpen}
                onClose={() => setFormOpen(false)}
                state={state}
                initial={saved?.preferences}
                onPlan={(plan, preferences) => {
                    commit((s) => updateSettings(s, { dietPlan: { plan, preferences, createdAt: new Date().toISOString() } }), 'Plan nutricional listo');
                    setFormOpen(false);
                    setViewOpen(true);
                }}
            />
            {saved && <DietPlanSheet open={viewOpen} onClose={() => setViewOpen(false)} plan={saved.plan} date={date} />}
        </Card>
    );
}

function Chips({ label, options, value, onChange, disabled = new Set() }) {
    const toggle = (o) => onChange(value.includes(o) ? value.filter((x) => x !== o) : [...value, o]);
    return (
        <fieldset>
            <legend className="mb-2 text-sm font-semibold">{label}</legend>
            <div className="flex flex-wrap gap-1.5">
                {options.map((o) => {
                    const on = value.includes(o) && !disabled.has(o);
                    return (
                        <button
                            key={o}
                            type="button"
                            role="checkbox"
                            aria-checked={on}
                            disabled={disabled.has(o)}
                            onClick={() => toggle(o)}
                            className={cx(
                                'rounded-full border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-30',
                                on ? 'border-primary bg-primary text-primary-fg' : 'border-border text-muted hover:text-fg'
                            )}
                        >
                            {o}
                        </button>
                    );
                })}
            </div>
        </fieldset>
    );
}

function DietQuestionnaire({ open, onClose, state, initial, onPlan }) {
    const [prefs, setPrefs] = useState(initial ?? DEFAULT_PREFS);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const abortRef = useRef(null);
    const set = (k) => (v) => setPrefs((p) => ({ ...p, [k]: v }));
    const banned = NOT_FOR[prefs.dietType] ?? new Set();
    const proteins = prefs.proteins.filter((x) => !banned.has(x));

    const submit = async (e) => {
        e.preventDefault();
        setError(null);
        if (!proteins.length) return setError('Elige al menos una proteína.');
        setBusy(true);
        abortRef.current = new AbortController();
        try {
            const plan = await postJSON('/api/ai/diet', buildDietInput(state, prefs), { signal: abortRef.current.signal });
            onPlan(plan, prefs);
        } catch (err) {
            if (err.name !== 'AbortError') setError(err.message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <Sheet
            open={open}
            onClose={() => {
                abortRef.current?.abort();
                onClose();
            }}
            title="Tu plan nutricional"
        >
            <form className="grid gap-5" onSubmit={submit}>
                <fieldset>
                    <legend className="mb-2 text-sm font-semibold">¿Qué tipo de alimentación sigues?</legend>
                    <div className="grid grid-cols-2 gap-1.5">
                        {DIET_OPTIONS.dietType.map((o) => (
                            <button
                                key={o.value}
                                type="button"
                                role="radio"
                                aria-checked={prefs.dietType === o.value}
                                onClick={() => set('dietType')(o.value)}
                                className={cx('rounded-xl border px-3 py-2 text-sm font-semibold', prefs.dietType === o.value ? 'border-primary bg-primary-soft text-primary' : 'border-border text-muted')}
                            >
                                {o.label}
                            </button>
                        ))}
                    </div>
                </fieldset>
                {prefs.dietType !== 'vegana' && (
                    <Chips label="Proteínas de origen animal que te gustan" options={DIET_OPTIONS.proteins.animal} value={prefs.proteins} onChange={set('proteins')} disabled={banned} />
                )}
                <Chips label="Proteínas vegetales que te gustan" options={DIET_OPTIONS.proteins.vegetal} value={prefs.proteins} onChange={set('proteins')} />
                <Chips label="Verduras que te gustan" options={DIET_OPTIONS.vegetables} value={prefs.vegetables} onChange={set('vegetables')} />
                <Chips label="Carbohidratos y frutas" options={DIET_OPTIONS.carbs} value={prefs.carbs} onChange={set('carbs')} />
                <Chips label="Grasas saludables" options={DIET_OPTIONS.fats} value={prefs.fats} onChange={set('fats')} />
                <div>
                    <p className="mb-2 text-sm font-semibold">Comidas al día</p>
                    <Segmented label="Comidas al día" value={prefs.mealsPerDay} onChange={set('mealsPerDay')} options={[3, 4, 5, 6].map((n) => ({ value: n, label: String(n) }))} />
                </div>
                <div>
                    <p className="mb-2 text-sm font-semibold">Tiempo para cocinar</p>
                    <Segmented
                        label="Tiempo para cocinar"
                        value={prefs.cookingTime}
                        onChange={set('cookingTime')}
                        options={[
                            { value: 'poco', label: 'Poco (15 min)' },
                            { value: 'normal', label: 'Normal' },
                            { value: 'mucho', label: 'Me gusta cocinar' }
                        ]}
                    />
                </div>
                <div>
                    <p className="mb-2 text-sm font-semibold">Presupuesto</p>
                    <Segmented
                        label="Presupuesto"
                        value={prefs.budget}
                        onChange={set('budget')}
                        options={[
                            { value: 'económico', label: 'Económico' },
                            { value: 'medio', label: 'Medio' },
                            { value: 'sin límite', label: 'Sin límite' }
                        ]}
                    />
                </div>
                <Field label="Tu cocina o país (opcional)" id="diet-cuisine" hint="Para que los platos te resulten familiares, p. ej. «Perú», «México», «España».">
                    <input id="diet-cuisine" className="input" maxLength={80} value={prefs.cuisine} onChange={(e) => set('cuisine')(e.target.value)} />
                </Field>
                <Field label="Alergias o alimentos que no comes (opcional)" id="diet-avoid">
                    <input id="diet-avoid" className="input" maxLength={300} value={prefs.avoid} onChange={(e) => set('avoid')(e.target.value)} placeholder="p. ej. lactosa, mariscos, cilantro" />
                </Field>
                <Field label="Algo más que deba saber (opcional)" id="diet-notes">
                    <textarea id="diet-notes" className="input min-h-20" maxLength={400} value={prefs.notes} onChange={(e) => set('notes')(e.target.value)} placeholder="p. ej. entreno por la tarde, ceno tarde, no desayuno mucho" />
                </Field>
                {error && (
                    <Alert tone="bad" title="No se pudo crear el plan">
                        {error}
                    </Alert>
                )}
                <Button type="submit" size="lg" loading={busy}>
                    <Sparkles className="h-4 w-4" aria-hidden /> {busy ? 'Preparando tu plan… (puede tardar un minuto)' : 'Crear mi plan'}
                </Button>
                <p className="text-xs text-muted">Se envían a la IA tus objetivos, edad, sexo, peso, altura, objetivo y estas preferencias; nunca tu nombre. Es una orientación, no sustituye a un profesional.</p>
            </form>
        </Sheet>
    );
}

function DietPlanSheet({ open, onClose, plan, date }) {
    const commit = useCommit();
    const [shopOpen, setShopOpen] = useState(false);
    return (
        <Sheet open={open} onClose={onClose} title="Mi plan nutricional" size="lg">
            <div className="grid gap-4" data-testid="diet-plan">
                <p className="text-sm">{plan.summary}</p>
                <div className="grid grid-cols-4 gap-2 text-center">
                    {[
                        ['kcal', plan.dailyTargets.kcal, ''],
                        ['Proteína', plan.dailyTargets.protein, 'g'],
                        ['Carbos', plan.dailyTargets.carbs, 'g'],
                        ['Grasa', plan.dailyTargets.fat, 'g']
                    ].map(([l, v, u]) => (
                        <div key={l} className="rounded-xl bg-surface-2 p-2">
                            <p className="text-base font-bold">
                                {fmt(v)}
                                {u}
                            </p>
                            <p className="text-[11px] text-muted">{l}</p>
                        </div>
                    ))}
                </div>
                {plan.warnings.length > 0 && (
                    <Alert tone="warn" title="Ten en cuenta">
                        <ul className="list-disc pl-4">
                            {plan.warnings.map((w) => (
                                <li key={w}>{w}</li>
                            ))}
                        </ul>
                    </Alert>
                )}
                {plan.meals.map((m, mi) => (
                    <section key={mi} className="rounded-2xl border border-border p-3">
                        <h3 className="mb-2 flex items-baseline justify-between gap-2 font-semibold">
                            {m.name} <span className="text-xs font-normal text-muted">{m.time}</span>
                        </h3>
                        <div className="grid gap-2">
                            {m.options.map((o, oi) => (
                                <details key={oi} className="group rounded-xl bg-surface-2 p-3" open={oi === 0}>
                                    <summary className="flex cursor-pointer list-none items-start justify-between gap-2">
                                        <span>
                                            <span className="block text-sm font-semibold">
                                                Opción {oi + 1}: {o.title}
                                            </span>
                                            <span className="block text-xs text-muted">
                                                {fmt(o.kcal)} kcal · P {fmt(o.protein)} · C {fmt(o.carbs)} · G {fmt(o.fat)}
                                            </span>
                                        </span>
                                        <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-muted transition group-open:rotate-180" aria-hidden />
                                    </summary>
                                    <ul className="mt-2 grid gap-0.5 text-sm">
                                        {o.ingredients.map((i, ii) => (
                                            <li key={ii} className="flex justify-between gap-2">
                                                <span>{i.food}</span>
                                                <span className="text-muted">{fmt(i.grams)} g</span>
                                            </li>
                                        ))}
                                    </ul>
                                    {o.prep && <p className="mt-2 text-xs text-muted">{o.prep}</p>}
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        className="mt-2"
                                        onClick={() => commit((s) => addMeal(s, optionToMeal(o, m.mealType, date)), `«${o.title}» añadido al diario`)}
                                    >
                                        <Plus className="h-4 w-4" aria-hidden /> Añadir al diario de hoy
                                    </Button>
                                </details>
                            ))}
                        </div>
                    </section>
                ))}
                {plan.tips.length > 0 && (
                    <section>
                        <h3 className="mb-1 font-semibold">Consejos</h3>
                        <ul className="list-disc pl-5 text-sm">
                            {plan.tips.map((t) => (
                                <li key={t}>{t}</li>
                            ))}
                        </ul>
                    </section>
                )}
                <Button variant="outline" onClick={() => setShopOpen((v) => !v)} aria-expanded={shopOpen}>
                    <ShoppingCart className="h-4 w-4" aria-hidden /> {shopOpen ? 'Ocultar' : 'Ver'} lista de la compra
                </Button>
                {shopOpen && (
                    <div className="grid gap-3 sm:grid-cols-2">
                        {plan.shoppingList.map((c) => (
                            <section key={c.category}>
                                <h4 className="text-sm font-semibold">{c.category}</h4>
                                <ul className="text-sm text-muted">
                                    {c.items.map((i) => (
                                        <li key={i}>· {i}</li>
                                    ))}
                                </ul>
                            </section>
                        ))}
                    </div>
                )}
                <p className="flex items-start gap-2 text-xs text-muted">
                    <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> Valores estimados por la IA. Orientativo; si tienes una condición médica, consulta a un profesional.
                </p>
            </div>
        </Sheet>
    );
}
