'use client';

import { useState } from 'react';
import { Camera, Plus, Sparkles, Trash2 } from 'lucide-react';
import { MEAL_TYPES, nutrientsFor, sumEntries } from '../../lib/nutrition.js';
import { deleteMeal, mealsOn, updateMeal } from '../../lib/state.js';
import { useCommit } from '../app-context.jsx';
import { Button, Sheet, fmt } from '../ui.jsx';
import { QuantityPanel } from './quantity-panel.jsx';

const SOURCE_ICON = { ai: Sparkles };

export function MealDiary({ state, date, onAdd }) {
    const meals = mealsOn(state, date);
    const [editing, setEditing] = useState(null);

    return (
        <div className="grid gap-3">
            {MEAL_TYPES.map((mt) => {
                const items = meals.filter((m) => m.mealType === mt.id);
                const total = sumEntries(items);
                return (
                    <section key={mt.id} className="card overflow-hidden" aria-labelledby={`meal-${mt.id}`}>
                        <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-3">
                            <div>
                                <h2 id={`meal-${mt.id}`} className="font-semibold">
                                    {mt.label}
                                </h2>
                                <p className="text-xs text-muted">
                                    {items.length ? `${fmt(total.kcal)} kcal · P ${fmt(total.protein)} · C ${fmt(total.carbs)} · G ${fmt(total.fat)}` : 'Sin registros'}
                                </p>
                            </div>
                            <div className="flex gap-1">
                                <Button variant="ghost" size="icon" onClick={() => onAdd(mt.id, 'photo')} aria-label={`Añadir ${mt.label.toLowerCase()} con foto`}>
                                    <Camera className="h-5 w-5" />
                                </Button>
                                <Button variant="secondary" size="icon" onClick={() => onAdd(mt.id, 'search')} aria-label={`Añadir a ${mt.label.toLowerCase()}`}>
                                    <Plus className="h-5 w-5" />
                                </Button>
                            </div>
                        </div>
                        {items.length > 0 && (
                            <ul className="border-t border-border">
                                {items.map((m) => {
                                    const n = nutrientsFor(m.per100, m.grams);
                                    const Icon = SOURCE_ICON[m.source];
                                    return (
                                        <li key={m.id} className="border-b border-border last:border-0">
                                            <button type="button" onClick={() => setEditing(m)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-surface-2">
                                                <span className="min-w-0 flex-1">
                                                    <span className="flex items-center gap-1.5 text-sm font-medium">
                                                        <span className="truncate">{m.name}</span>
                                                        {Icon && <Icon className="h-3.5 w-3.5 shrink-0 text-primary" aria-label="Registrado con IA" />}
                                                    </span>
                                                    <span className="block text-xs text-muted">
                                                        {fmt(m.grams)} g · P {fmt(n.protein, 1)} · C {fmt(n.carbs, 1)} · G {fmt(n.fat, 1)}
                                                    </span>
                                                </span>
                                                <span className="shrink-0 text-sm font-semibold">{fmt(n.kcal)}</span>
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </section>
                );
            })}
            <EditMealSheet meal={editing} onClose={() => setEditing(null)} />
        </div>
    );
}

function EditMealSheet({ meal, onClose }) {
    const commit = useCommit();
    const [mealType, setMealType] = useState(meal?.mealType);
    const [lastId, setLastId] = useState(null);
    if (meal && meal.id !== lastId) {
        setLastId(meal.id);
        setMealType(meal.mealType);
    }
    if (!meal) return <Sheet open={false} />;
    return (
        <Sheet open={Boolean(meal)} onClose={onClose} title="Editar alimento">
            <QuantityPanel
                key={meal.id}
                food={meal}
                initialGrams={meal.grams}
                mealType={mealType}
                onMealType={setMealType}
                submitLabel="Guardar cambios"
                onSubmit={(grams) => commit((s) => updateMeal(s, meal.id, { grams, mealType }), 'Cambios guardados') && onClose()}
                extra={
                    <Button
                        variant="danger-ghost"
                        onClick={() => {
                            const removed = meal;
                            commit((s) => deleteMeal(s, removed.id), `${removed.name} eliminado`, {
                                label: 'Deshacer',
                                onClick: () => commit((s) => ({ ...s, meals: [...s.meals, removed] }), 'Restaurado')
                            });
                            onClose();
                        }}
                    >
                        <Trash2 className="h-4 w-4" aria-hidden />
                        Eliminar
                    </Button>
                }
            />
        </Sheet>
    );
}
