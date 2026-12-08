'use client';

import { useMemo } from 'react';
import { Plus, Target } from 'lucide-react';
import { FOODS } from '../lib/foods-db.js';
import { mealTypeLabel, suggestMealType } from '../lib/nutrition.js';
import { addMeal, deleteMeal, newId, recentFoods } from '../lib/state.js';
import { MIN_REMAINING_KCAL, portionLabel, suggestFoods } from '../lib/suggest.js';
import { todayISO } from '../lib/dates.js';
import { useCommit } from './app-context.jsx';
import { useDayData } from './day-summary.jsx';
import { Button, Card, SectionTitle, fmt } from './ui.jsx';

/** "Cierra tu día": qué comer para completar los objetivos de hoy. */
export function CloseDayCard({ state, date }) {
    const commit = useCommit();
    const { targets, meals, totals, remaining } = useDayData(state, date);
    const remainingMacros = targets
        ? { kcal: remaining, protein: targets.proteinG - totals.protein, carbs: targets.carbsG - totals.carbs, fat: targets.fatG - totals.fat }
        : null;
    const key = remainingMacros ? `${Math.round(remainingMacros.kcal / 25)}|${Math.round(remainingMacros.protein / 5)}|${Math.round(remainingMacros.carbs / 10)}|${Math.round(remainingMacros.fat / 5)}` : '';
    const foods = state.customFoods;
    const recent = state.meals;
    const suggestions = useMemo(() => {
        if (!remainingMacros) return [];
        const favoriteIds = new Set(recentFoods({ meals: recent }, 20).map((r) => r.foodId).filter(Boolean));
        return suggestFoods(remainingMacros, [...foods, ...FOODS], { limit: 3, favoriteIds });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, foods, recent]);

    if (!targets || !meals.length || date > todayISO() || remaining < MIN_REMAINING_KCAL || !suggestions.length) return null;
    const mealType = date === todayISO() ? suggestMealType() : 'dinner';

    const add = (s) => {
        const id = newId();
        commit(
            (st) =>
                addMeal(st, {
                    id,
                    date,
                    mealType,
                    name: s.food.name,
                    grams: s.grams,
                    per100: s.food.per100,
                    source: s.food.custom ? 'custom' : 'db',
                    foodId: s.food.id
                }),
            `${s.food.name} → ${mealTypeLabel(mealType)}`,
            { label: 'Deshacer', onClick: () => commit((st) => deleteMeal(st, id), 'Deshecho') }
        );
    };

    return (
        <Card data-testid="close-day">
            <SectionTitle>
                <span className="flex items-center gap-2">
                    <Target className="h-5 w-5 text-primary" aria-hidden /> Cierra tu día
                </span>
            </SectionTitle>
            <p className="-mt-1 mb-3 text-sm text-muted">
                Te faltan {fmt(remaining)} kcal{remainingMacros.protein > 5 ? ` y ${fmt(remainingMacros.protein)} g de proteína` : ''}. Ideas que encajan:
            </p>
            <ul className="grid gap-2">
                {suggestions.map((s) => (
                    <li key={s.food.id} className="flex items-center gap-3 rounded-xl bg-surface-2 p-3">
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{s.food.name}</p>
                            <p className="text-xs text-muted">
                                {portionLabel(s)} · {fmt(s.nutrients.kcal)} kcal · P {fmt(s.nutrients.protein)} · C {fmt(s.nutrients.carbs)} · G {fmt(s.nutrients.fat)}
                            </p>
                            <p className="mt-0.5 text-xs font-medium text-primary">{s.reason}</p>
                        </div>
                        <Button variant="secondary" size="icon" aria-label={`Añadir ${s.food.name} a ${mealTypeLabel(mealType).toLowerCase()}`} onClick={() => add(s)}>
                            <Plus className="h-4 w-4" />
                        </Button>
                    </li>
                ))}
            </ul>
        </Card>
    );
}
