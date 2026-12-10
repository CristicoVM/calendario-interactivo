'use client';

import { useState } from 'react';
import { Copy } from 'lucide-react';
import { useAppState } from '../../lib/store.js';
import { addDays } from '../../lib/dates.js';
import { copyMealsToDate, mealsOn } from '../../lib/state.js';
import { useApp, useCommit } from '../../components/app-context.jsx';
import { PageHeader } from '../../components/app-shell.jsx';
import { DateNav } from '../../components/date-nav.jsx';
import { useDayData } from '../../components/day-summary.jsx';
import { MealDiary } from '../../components/food/meal-diary.jsx';
import { AddFoodSheet } from '../../components/food/add-food-sheet.jsx';
import { DietPlanCard } from '../../components/food/diet-plan.jsx';
import { NutrientLine } from '../../components/food/shared.jsx';
import { Button, Card, ProgressBar, fmt } from '../../components/ui.jsx';

export default function MealsPage() {
    const state = useAppState();
    const { date } = useApp();
    const commit = useCommit();
    const [add, setAdd] = useState(null);
    const { totals, budget, meals } = useDayData(state, date);
    const yesterday = addDays(date, -1);
    const yesterdayCount = mealsOn(state, yesterday).length;

    return (
        <>
            <PageHeader title="Comidas" subtitle="Tu diario de alimentación" />
            <DateNav />
            <Card className="mb-4">
                <div className="mb-2 flex items-baseline justify-between">
                    <p className="text-sm font-semibold">
                        {fmt(totals.kcal)} <span className="font-normal text-muted">/ {fmt(budget)} kcal</span>
                    </p>
                    <p className="text-xs text-muted">{budget - totals.kcal >= 0 ? `Quedan ${fmt(budget - totals.kcal)}` : `${fmt(totals.kcal - budget)} de más`}</p>
                </div>
                <ProgressBar value={totals.kcal} max={budget} label="Calorías del día" />
                <NutrientLine n={totals} className="mt-2" />
            </Card>
            {meals.length === 0 && yesterdayCount > 0 && (
                <Button variant="outline" className="mb-4 w-full" onClick={() => commit((s) => copyMealsToDate(s, yesterday, date), `${yesterdayCount} alimentos copiados del día anterior`)}>
                    <Copy className="h-4 w-4" aria-hidden /> Copiar las comidas del día anterior ({yesterdayCount})
                </Button>
            )}
            <MealDiary state={state} date={date} onAdd={(mealType, tab) => setAdd({ mealType, tab })} />
            <div className="mt-4">
                <DietPlanCard state={state} date={date} />
            </div>
            <AddFoodSheet open={Boolean(add)} onClose={() => setAdd(null)} date={date} defaultMealType={add?.mealType} initialTab={add?.tab} />
        </>
    );
}
