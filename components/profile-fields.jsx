'use client';

import { ACTIVITY_LEVELS, GOALS } from '../lib/nutrition.js';
import { Field, NumberInput, Segmented, cx } from './ui.jsx';

export function PersonalFields({ value, onChange, errors = {}, showWeight = true }) {
    const set = (k) => (v) => onChange({ ...value, [k]: v });
    return (
        <div className="grid gap-4">
            <Field label="Nombre (opcional)" id="pf-name">
                <input id="pf-name" className="input" value={value.name ?? ''} onChange={(e) => set('name')(e.target.value)} maxLength={40} autoComplete="given-name" />
            </Field>
            <Field label="Sexo biológico" error={errors.sex} hint="Se usa en la fórmula del metabolismo basal.">
                <Segmented
                    label="Sexo biológico"
                    value={value.sex}
                    onChange={set('sex')}
                    options={[
                        { value: 'female', label: 'Mujer' },
                        { value: 'male', label: 'Hombre' }
                    ]}
                />
            </Field>
            <Field label="Fecha de nacimiento" id="pf-birth" error={errors.birthDate}>
                <input id="pf-birth" type="date" className="input" value={value.birthDate ?? ''} onChange={(e) => set('birthDate')(e.target.value)} max="2015-12-31" />
            </Field>
            <div className={cx('grid gap-4', showWeight && 'grid-cols-2')}>
                <Field label="Altura (cm)" id="pf-height" error={errors.heightCm}>
                    <NumberInput id="pf-height" value={value.heightCm} onChange={set('heightCm')} placeholder="170" decimals={false} />
                </Field>
                {showWeight && (
                    <Field label="Peso (kg)" id="pf-weight" error={errors.weightKg}>
                        <NumberInput id="pf-weight" value={value.weightKg} onChange={set('weightKg')} placeholder="70" />
                    </Field>
                )}
            </div>
        </div>
    );
}

export function ActivityFields({ value, onChange, error }) {
    return (
        <fieldset>
            <legend className="label">Nivel de actividad habitual</legend>
            <div className="grid gap-2" role="radiogroup">
                {ACTIVITY_LEVELS.map((a) => {
                    const active = value.activity === a.id;
                    return (
                        <button
                            key={a.id}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => onChange({ ...value, activity: a.id })}
                            className={cx(
                                'flex items-center justify-between rounded-xl border p-3 text-left transition',
                                active ? 'border-primary bg-primary-soft' : 'border-border bg-surface hover:bg-surface-2'
                            )}
                        >
                            <span>
                                <span className="block text-sm font-semibold">{a.label}</span>
                                <span className="block text-xs text-muted">{a.description}</span>
                            </span>
                            <span className="text-xs text-muted">×{a.factor}</span>
                        </button>
                    );
                })}
            </div>
            {error && <p className="mt-1 text-xs font-medium text-bad">{error}</p>}
        </fieldset>
    );
}

const RATE_LABEL = (r) => (r === 0 ? '—' : `${String(r).replace('.', ',')} kg/sem`);

export function GoalFields({ value, onChange, error }) {
    const goal = GOALS.find((g) => g.id === value.goal);
    return (
        <div className="grid gap-4">
            <fieldset>
                <legend className="label">Objetivo</legend>
                <div className="grid grid-cols-3 gap-2" role="radiogroup">
                    {GOALS.map((g) => {
                        const active = value.goal === g.id;
                        return (
                            <button
                                key={g.id}
                                type="button"
                                role="radio"
                                aria-checked={active}
                                onClick={() => onChange({ ...value, goal: g.id, rateKgPerWeek: g.defaultRate })}
                                className={cx(
                                    'rounded-xl border p-3 text-center text-sm font-semibold transition',
                                    active ? 'border-primary bg-primary-soft text-primary' : 'border-border bg-surface hover:bg-surface-2'
                                )}
                            >
                                {g.label}
                            </button>
                        );
                    })}
                </div>
                {error && <p className="mt-1 text-xs font-medium text-bad">{error}</p>}
            </fieldset>
            {goal && goal.id !== 'maintain' && (
                <Field label={goal.id === 'lose' ? 'Ritmo de pérdida' : 'Ritmo de ganancia'} hint="Un ritmo moderado es más fácil de mantener y preserva masa muscular.">
                    <Segmented
                        label="Ritmo"
                        value={Number(value.rateKgPerWeek)}
                        onChange={(r) => onChange({ ...value, rateKgPerWeek: r })}
                        options={goal.rates.map((r) => ({ value: r, label: RATE_LABEL(r) }))}
                        size="sm"
                    />
                </Field>
            )}
        </div>
    );
}
