'use client';

import { Suspense, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronRight, Search } from 'lucide-react';
import { EQUIPMENT, FAMILIES, GUIDE } from '../../lib/exercise-guide.js';
import { MUSCLES } from '../../lib/training.js';
import { normalizeText } from '../../lib/foods-db.js';
import { useAppState } from '../../lib/store.js';
import { PageHeader } from '../../components/app-shell.jsx';
import { ExerciseGuideSheet } from '../../components/exercise/exercise-guide.jsx';
import { Card, cx } from '../../components/ui.jsx';

function Library() {
    const state = useAppState();
    const router = useRouter();
    const params = useSearchParams();
    const openId = params.get('ver');
    const [q, setQ] = useState('');
    const [muscle, setMuscle] = useState('all');
    const [equipment, setEquipment] = useState('all');

    const nq = normalizeText(q);
    const list = useMemo(
        () =>
            GUIDE.filter(
                (e) =>
                    (muscle === 'all' || e.muscle === muscle) &&
                    (equipment === 'all' || e.equipment === equipment) &&
                    (!nq || normalizeText(`${e.name} ${MUSCLES[e.muscle]} ${e.equipment} ${FAMILIES[e.family]}`).includes(nq))
            ),
        [nq, muscle, equipment]
    );
    const groups = Object.keys(MUSCLES)
        .map((m) => [m, list.filter((e) => e.muscle === m)])
        .filter(([, l]) => l.length);

    const open = (id) => router.push(`/ejercicios?ver=${id}`, { scroll: false });
    const close = () => router.replace('/ejercicios', { scroll: false });

    return (
        <>
            <PageHeader title="Ejercicios" subtitle={`${GUIDE.length} ejercicios con técnica en 3D y variantes`} />
            <div className="sticky top-0 z-10 -mx-4 mb-3 grid gap-2 bg-bg/95 px-4 pb-2 pt-1 backdrop-blur md:static md:mx-0 md:bg-transparent md:px-0">
                <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
                    <input className="input pl-9" placeholder="Buscar ejercicio, músculo o material" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar ejercicio" />
                </div>
                <Chips label="Músculo" value={muscle} onChange={setMuscle} options={[['all', 'Todos'], ...Object.entries(MUSCLES)]} />
                <Chips label="Material" value={equipment} onChange={setEquipment} options={[['all', 'Todo'], ...EQUIPMENT.map((e) => [e, e])]} />
            </div>

            {groups.length === 0 && <p className="py-8 text-center text-sm text-muted">No hay ejercicios con esos filtros.</p>}
            <div className="grid gap-4">
                {groups.map(([m, l]) => (
                    <section key={m}>
                        <h2 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">{MUSCLES[m]}</h2>
                        <Card className="divide-y divide-border p-0">
                            {l.map((e) => (
                                <button key={e.id} type="button" onClick={() => open(e.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-2">
                                    <span className="min-w-0 flex-1">
                                        <span className="block text-sm font-medium">{e.name}</span>
                                        <span className="block text-xs text-muted">
                                            {e.equipment} · {e.compound ? 'Multiarticular' : 'Aislamiento'}
                                        </span>
                                    </span>
                                    <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden />
                                </button>
                            ))}
                        </Card>
                    </section>
                ))}
            </div>
            <ExerciseGuideSheet id={openId} onClose={close} goal={state?.profile?.goal} />
        </>
    );
}

function Chips({ label, value, onChange, options }) {
    return (
        <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-0.5 md:mx-0 md:flex-wrap md:px-0" role="radiogroup" aria-label={label}>
            {options.map(([v, l]) => (
                <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={value === v}
                    onClick={() => onChange(v)}
                    className={cx(
                        'shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold',
                        value === v ? 'border-primary bg-primary text-primary-fg' : 'border-border bg-surface text-muted hover:text-fg'
                    )}
                >
                    {l}
                </button>
            ))}
        </div>
    );
}

export default function ExercisesPage() {
    return (
        <Suspense>
            <Library />
        </Suspense>
    );
}
