'use client';

import { MEAL_TYPES, nutrientsFor } from '../../lib/nutrition.js';
import { fmt, Segmented } from '../ui.jsx';

export function MealTypePicker({ value, onChange }) {
    return <Segmented label="Comida" size="sm" value={value} onChange={onChange} options={MEAL_TYPES.map((m) => ({ value: m.id, label: m.label }))} />;
}

/** "120 kcal · P 10 g · C 5 g · G 3 g" con color por macro. */
export function NutrientLine({ n, className = '' }) {
    return (
        <p className={`flex flex-wrap items-center gap-x-2.5 text-xs text-muted ${className}`}>
            <span className="font-semibold text-fg">{fmt(n.kcal)} kcal</span>
            <MacroDot color="var(--protein)" label="P" value={n.protein} />
            <MacroDot color="var(--carbs)" label="C" value={n.carbs} />
            <MacroDot color="var(--fat)" label="G" value={n.fat} />
        </p>
    );
}

function MacroDot({ color, label, value }) {
    const full = { P: 'Proteína', C: 'Carbohidratos', G: 'Grasa' }[label];
    return (
        <span className="inline-flex items-center gap-1" title={full}>
            <span className="h-2 w-2 rounded-full" style={{ background: color }} aria-hidden />
            <span className="sr-only">{full}</span>
            <span aria-hidden>{label}</span> {fmt(value, value < 10 && value % 1 ? 1 : 0)} g
        </span>
    );
}

export function NutrientGrid({ per100, grams }) {
    const n = nutrientsFor(per100, grams);
    const cells = [
        ['Calorías', `${fmt(n.kcal)}`, 'kcal', 'var(--primary)'],
        ['Proteína', fmt(n.protein, 1), 'g', 'var(--protein)'],
        ['Carbohidratos', fmt(n.carbs, 1), 'g', 'var(--carbs)'],
        ['Grasa', fmt(n.fat, 1), 'g', 'var(--fat)']
    ];
    return (
        <div className="grid grid-cols-4 gap-2" aria-live="polite">
            {cells.map(([label, v, u, c]) => (
                <div key={label} className="rounded-xl bg-surface-2 p-2 text-center">
                    <span className="mx-auto mb-1 block h-1 w-5 rounded-full" style={{ background: c }} aria-hidden />
                    <p className="text-sm font-bold">
                        {v}
                        <span className="text-xs font-medium text-muted"> {u}</span>
                    </p>
                    <p className="truncate text-[10px] text-muted">{label}</p>
                </div>
            ))}
        </div>
    );
}
