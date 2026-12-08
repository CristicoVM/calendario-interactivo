'use client';

import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Button, Field, NumberInput, cx, fmt } from '../ui.jsx';
import { MealTypePicker, NutrientGrid } from './shared.jsx';

/**
 * Elegir cantidad y comida para un alimento.
 * food: { name, per100, serving?: {name, grams} }
 */
export function QuantityPanel({ food, initialGrams, mealType, onMealType, onBack, onSubmit, submitLabel = 'Añadir', extra }) {
    const [grams, setGrams] = useState(String(initialGrams ?? food.serving?.grams ?? 100));
    const g = Number(grams);
    const valid = g > 0 && g <= 5000;
    const serving = food.serving && food.serving.grams !== 100 ? food.serving : null;
    const chips = serving
        ? [
              [`½ ${serving.name}`, serving.grams / 2],
              [`1 ${serving.name}`, serving.grams],
              [`2 ${serving.name}`, serving.grams * 2],
              ['100 g', 100]
          ]
        : [
              ['50 g', 50],
              ['100 g', 100],
              ['150 g', 150],
              ['200 g', 200]
          ];

    return (
        <form
            className="grid gap-4"
            onSubmit={(e) => {
                e.preventDefault();
                if (valid) onSubmit(Math.round(g * 10) / 10);
            }}
        >
            <div className="flex items-start gap-2">
                {onBack && (
                    <Button variant="ghost" size="icon" onClick={onBack} aria-label="Volver">
                        <ArrowLeft className="h-5 w-5" />
                    </Button>
                )}
                <div className="min-w-0 pt-1.5">
                    <p className="font-semibold leading-tight">{food.name}</p>
                    <p className="text-xs text-muted">
                        Por 100 g: {fmt(food.per100.kcal)} kcal · P {fmt(food.per100.protein, 1)} · C {fmt(food.per100.carbs, 1)} · G {fmt(food.per100.fat, 1)}
                    </p>
                </div>
            </div>
            <Field label="Cantidad (gramos)" id="qty-grams" error={grams !== '' && !valid ? 'Introduce entre 1 y 5000 g.' : null}>
                <NumberInput id="qty-grams" value={grams} onChange={setGrams} data-autofocus className="text-lg font-semibold" />
            </Field>
            <div className="flex flex-wrap gap-2">
                {chips.map(([label, v]) => (
                    <button
                        key={label}
                        type="button"
                        onClick={() => setGrams(String(Math.round(v)))}
                        className={cx('rounded-full border px-3 py-1.5 text-xs font-medium', Number(grams) === Math.round(v) ? 'border-primary bg-primary-soft text-primary' : 'border-border hover:bg-surface-2')}
                    >
                        {label} <span className="text-muted">({fmt(v)} g)</span>
                    </button>
                ))}
            </div>
            <NutrientGrid per100={food.per100} grams={valid ? g : 0} />
            <Field label="Comida">
                <MealTypePicker value={mealType} onChange={onMealType} />
            </Field>
            {extra}
            <Button type="submit" size="lg" disabled={!valid}>
                {submitLabel}
            </Button>
        </form>
    );
}
