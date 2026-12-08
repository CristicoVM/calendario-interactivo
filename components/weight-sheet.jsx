'use client';

import { useEffect, useState } from 'react';
import { setWeight, weightOn } from '../lib/state.js';
import { todayISO } from '../lib/dates.js';
import { useCommit } from './app-context.jsx';
import { Button, Field, NumberInput, Sheet } from './ui.jsx';

export function WeightSheet({ open, onClose, state, date }) {
    const commit = useCommit();
    const [d, setD] = useState(date);
    const [kg, setKg] = useState('');
    useEffect(() => {
        if (open) {
            setD(date);
            const existing = state.weights.find((w) => w.date === date);
            setKg(String(existing?.kg ?? weightOn(state, date) ?? ''));
        }
    }, [open, date, state]);
    const v = Number(kg);
    const valid = v >= 30 && v <= 300;
    return (
        <Sheet open={open} onClose={onClose} title="Registrar peso" size="sm">
            <form
                className="grid gap-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    if (valid && commit((s) => setWeight(s, d, v), 'Peso guardado')) onClose();
                }}
            >
                <Field label="Fecha" id="w-date">
                    <input id="w-date" type="date" className="input" value={d} max={todayISO()} onChange={(e) => e.target.value && setD(e.target.value)} />
                </Field>
                <Field label="Peso (kg)" id="w-kg" error={kg !== '' && !valid ? 'Introduce un peso entre 30 y 300 kg.' : null} hint="Para comparar mejor, pésate a la misma hora, en ayunas.">
                    <NumberInput id="w-kg" value={kg} onChange={setKg} data-autofocus className="text-lg font-semibold" />
                </Field>
                <Button type="submit" size="lg" disabled={!valid}>
                    Guardar
                </Button>
            </form>
        </Sheet>
    );
}
