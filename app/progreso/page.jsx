'use client';

import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAppState } from '../../lib/store.js';
import { PageHeader } from '../../components/app-shell.jsx';
import { Segmented } from '../../components/ui.jsx';
import { WeightTab } from '../../components/progress/weight-tab.jsx';
import { NutritionTab } from '../../components/progress/nutrition-tab.jsx';
import { TrainingTab } from '../../components/progress/training-tab.jsx';

const TABS = [
    { value: 'peso', label: 'Peso' },
    { value: 'nutricion', label: 'Nutrición' },
    { value: 'entreno', label: 'Entreno' }
];

function Progress() {
    const state = useAppState();
    const params = useSearchParams();
    const router = useRouter();
    const tab = TABS.some((t) => t.value === params.get('tab')) ? params.get('tab') : 'peso';
    return (
        <>
            <PageHeader title="Progreso" subtitle="Tu evolución y análisis" />
            <Segmented label="Sección" options={TABS} value={tab} onChange={(v) => router.replace(`/progreso?tab=${v}`, { scroll: false })} className="mb-4" />
            {tab === 'peso' && <WeightTab state={state} />}
            {tab === 'nutricion' && <NutritionTab state={state} />}
            {tab === 'entreno' && <TrainingTab state={state} />}
        </>
    );
}

export default function ProgressPage() {
    return (
        <Suspense>
            <Progress />
        </Suspense>
    );
}
