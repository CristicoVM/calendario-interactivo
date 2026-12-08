'use client';

import { fmt, Alert } from './ui.jsx';

export function TargetsSummary({ targets }) {
    if (!targets) return null;
    const rows = [
        ['Metabolismo basal (Mifflin-St Jeor)', `${fmt(targets.bmr)} kcal`],
        ['Gasto diario estimado', `${fmt(targets.tdee)} kcal`],
        ['Ajuste por objetivo', `${targets.adjustment > 0 ? '+' : ''}${fmt(targets.adjustment)} kcal`]
    ];
    return (
        <div className="grid gap-3">
            <div className="rounded-2xl bg-primary-soft p-4 text-center">
                <p className="text-sm text-muted">Objetivo diario</p>
                <p className="text-4xl font-bold text-primary">
                    {fmt(targets.calories)} <span className="text-lg font-semibold">kcal</span>
                </p>
                <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
                    <Macro label="Proteína" value={targets.proteinG} color="var(--protein)" />
                    <Macro label="Carbohidratos" value={targets.carbsG} color="var(--carbs)" />
                    <Macro label="Grasa" value={targets.fatG} color="var(--fat)" />
                </div>
            </div>
            <dl className="grid gap-1.5 text-sm">
                {rows.map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-2">
                        <dt className="text-muted">{k}</dt>
                        <dd className="font-medium">{v}</dd>
                    </div>
                ))}
                <div className="flex justify-between gap-2">
                    <dt className="text-muted">Agua recomendada</dt>
                    <dd className="font-medium">{fmt(targets.waterMl / 1000, 1)} L</dd>
                </div>
            </dl>
            {targets.warnings?.map((w) => (
                <Alert key={w} tone="warn">
                    {w}
                </Alert>
            ))}
        </div>
    );
}

function Macro({ label, value, color }) {
    return (
        <div className="rounded-xl bg-surface p-2">
            <span className="mx-auto mb-1 block h-1.5 w-6 rounded-full" style={{ background: color }} aria-hidden />
            <p className="font-bold">{fmt(value)} g</p>
            <p className="text-xs text-muted">{label}</p>
        </div>
    );
}
