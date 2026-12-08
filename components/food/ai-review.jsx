'use client';

import { useMemo, useState } from 'react';
import { ChevronDown, Database, TriangleAlert } from 'lucide-react';
import { bestMatch, FOODS } from '../../lib/foods-db.js';
import { checkEnergyConsistency, nutrientsFor, sumEntries, validatePer100 } from '../../lib/nutrition.js';
import { Alert, Badge, Button, Field, NumberInput, cx, fmt } from '../ui.jsx';
import { MealTypePicker, NutrientLine } from './shared.jsx';

const CONF = { alta: 'good', media: 'warn', baja: 'bad' };

/**
 * Revisión de los alimentos detectados por la IA antes de guardarlos.
 * El usuario puede corregir nombre, gramos y valores, descartar elementos o
 * sustituir los valores por los de la base de datos local.
 */
export function AIReview({ result, mealType, onMealType, onConfirm, onRetry, customFoods = [] }) {
    const [items, setItems] = useState(() =>
        result.items.map((it, i) => ({
            key: i,
            include: true,
            name: it.name,
            grams: String(it.estimatedGrams),
            per100: { ...it.per100 },
            confidence: it.confidence,
            notes: it.notes,
            source: 'ai',
            foodId: null,
            match: bestMatch(it.name, [...customFoods, ...FOODS])
        }))
    );
    const [open, setOpen] = useState(null);

    const set = (key, patch) => setItems((all) => all.map((x) => (x.key === key ? { ...x, ...patch } : x)));
    const valid = (x) => Number(x.grams) > 0 && Number(x.grams) <= 5000 && x.name.trim() && validatePer100(x.per100).length === 0;
    const included = items.filter((x) => x.include);
    const allValid = included.length > 0 && included.every(valid);
    const total = useMemo(() => sumEntries(included.filter(valid).map((x) => ({ per100: x.per100, grams: Number(x.grams) }))), [items]); // eslint-disable-line react-hooks/exhaustive-deps

    if (!result.isFood) {
        return (
            <div className="grid gap-4">
                <Alert tone="warn" title="No se ha reconocido comida">
                    {result.description || 'Prueba con otra foto donde la comida se vea bien iluminada y centrada, o describe lo que has comido.'}
                </Alert>
                <Button variant="outline" onClick={onRetry}>
                    Intentar de nuevo
                </Button>
            </div>
        );
    }

    return (
        <div className="grid gap-4">
            {result.description && <p className="text-sm text-muted">{result.description}</p>}
            <Alert tone="info">Revisa las cantidades: la IA hace una estimación visual. Toca un alimento para ajustar sus valores.</Alert>
            <ul className="grid gap-2" aria-label="Alimentos detectados">
                {items.map((x) => {
                    const n = nutrientsFor(x.per100, Number(x.grams) || 0);
                    const errs = validatePer100(x.per100);
                    const consistent = checkEnergyConsistency(x.per100).ok;
                    return (
                        <li key={x.key} className={cx('rounded-xl border p-3 transition', x.include ? 'border-border bg-surface' : 'border-dashed border-border opacity-60')}>
                            <div className="flex items-start gap-3">
                                <input
                                    type="checkbox"
                                    className="mt-3 h-5 w-5 shrink-0 accent-[var(--primary)]"
                                    checked={x.include}
                                    onChange={(e) => set(x.key, { include: e.target.checked })}
                                    aria-label={`Incluir ${x.name}`}
                                />
                                <div className="grid min-w-0 flex-1 gap-2">
                                    <div className="flex items-center gap-2">
                                        <input className="input h-10 flex-1 py-1.5 text-sm font-semibold" value={x.name} onChange={(e) => set(x.key, { name: e.target.value })} aria-label="Nombre del alimento" maxLength={80} />
                                        <div className="relative w-24 shrink-0">
                                            <NumberInput className="h-10 py-1.5 pr-7 text-sm" value={x.grams} onChange={(v) => set(x.key, { grams: v })} aria-label={`Gramos de ${x.name}`} />
                                            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted">g</span>
                                        </div>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <NutrientLine n={n} />
                                        {x.source === 'ai' && <Badge tone={CONF[x.confidence]}>Confianza {x.confidence}</Badge>}
                                        {x.source === 'db' && <Badge tone="primary">Valores de la base de datos</Badge>}
                                    </div>
                                    {x.notes && x.source === 'ai' && <p className="text-xs text-muted">{x.notes}</p>}
                                    {x.match && x.source === 'ai' && (
                                        <button
                                            type="button"
                                            className="flex items-center gap-1.5 text-left text-xs font-medium text-primary"
                                            onClick={() => set(x.key, { per100: { ...x.match.per100 }, source: 'db', foodId: x.match.id, name: x.match.name })}
                                        >
                                            <Database className="h-3.5 w-3.5 shrink-0" aria-hidden />
                                            Usar valores de «{x.match.name}» ({fmt(x.match.per100.kcal)} kcal/100 g)
                                        </button>
                                    )}
                                    <button type="button" className="flex items-center gap-1 text-xs text-muted" onClick={() => setOpen(open === x.key ? null : x.key)} aria-expanded={open === x.key}>
                                        <ChevronDown className={cx('h-3.5 w-3.5 transition', open === x.key && 'rotate-180')} aria-hidden />
                                        Valores por 100 g
                                    </button>
                                    {open === x.key && (
                                        <div className="grid grid-cols-5 gap-1.5">
                                            {[
                                                ['kcal', 'kcal'],
                                                ['protein', 'Prot.'],
                                                ['carbs', 'Carb.'],
                                                ['fat', 'Grasa'],
                                                ['fiber', 'Fibra']
                                            ].map(([k, l]) => (
                                                <label key={k} className="text-[10px] text-muted">
                                                    {l}
                                                    <NumberInput className="h-9 px-2 py-1 text-xs" value={x.per100[k]} onChange={(v) => set(x.key, { per100: { ...x.per100, [k]: v }, source: x.source === 'db' ? 'edited' : x.source })} />
                                                </label>
                                            ))}
                                        </div>
                                    )}
                                    {x.include && errs.length > 0 && <p className="text-xs font-medium text-bad">{errs[0]}</p>}
                                    {x.include && !errs.length && !consistent && (
                                        <p className="flex items-center gap-1 text-xs text-warn">
                                            <TriangleAlert className="h-3.5 w-3.5" aria-hidden /> Las calorías no cuadran con los macronutrientes.
                                        </p>
                                    )}
                                </div>
                            </div>
                        </li>
                    );
                })}
            </ul>
            {result.warnings?.length > 0 && (
                <Alert tone="warn">
                    <ul className="list-disc pl-4">
                        {result.warnings.map((w) => (
                            <li key={w}>{w}</li>
                        ))}
                    </ul>
                </Alert>
            )}
            <div className="rounded-xl bg-surface-2 p-3">
                <p className="mb-1 text-xs font-medium text-muted">Total seleccionado</p>
                <NutrientLine n={total} className="text-sm" />
            </div>
            <Field label="Comida">
                <MealTypePicker value={mealType} onChange={onMealType} />
            </Field>
            <div className="flex gap-2">
                <Button variant="outline" onClick={onRetry}>
                    Repetir
                </Button>
                <Button
                    className="flex-1"
                    size="lg"
                    disabled={!allValid}
                    onClick={() =>
                        onConfirm(
                            included.map((x) => ({
                                name: x.name.trim(),
                                grams: Number(x.grams),
                                per100: Object.fromEntries(Object.entries(x.per100).map(([k, v]) => [k, Number(v) || 0])),
                                source: x.source === 'db' ? 'db' : 'ai',
                                foodId: x.foodId
                            }))
                        )
                    }
                >
                    Añadir {included.length} {included.length === 1 ? 'alimento' : 'alimentos'}
                </Button>
            </div>
        </div>
    );
}
