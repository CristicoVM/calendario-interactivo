'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { addDays, relativeLabel, todayISO } from '../lib/dates.js';
import { useApp } from './app-context.jsx';
import { Button } from './ui.jsx';

export function DateNav() {
    const { date, setDate } = useApp();
    const today = todayISO();
    return (
        <div className="mb-4 flex items-center gap-1 rounded-[20px] bg-surface p-1 shadow-[var(--shadow-card)]">
            <Button variant="ghost" size="icon" onClick={() => setDate(addDays(date, -1))} aria-label="Día anterior">
                <ChevronLeft className="h-5 w-5" />
            </Button>
            <label className="relative flex flex-1 cursor-pointer items-center justify-center">
                <span className="text-sm font-semibold" data-testid="current-date">
                    {relativeLabel(date, today)}
                </span>
                <input
                    type="date"
                    value={date}
                    max={addDays(today, 365)}
                    onChange={(e) => e.target.value && setDate(e.target.value)}
                    className="absolute inset-0 cursor-pointer opacity-0"
                    aria-label="Elegir fecha"
                />
            </label>
            {date !== today && (
                <Button variant="secondary" size="sm" onClick={() => setDate(today)}>
                    Hoy
                </Button>
            )}
            <Button variant="ghost" size="icon" onClick={() => setDate(addDays(date, 1))} aria-label="Día siguiente">
                <ChevronRight className="h-5 w-5" />
            </Button>
        </div>
    );
}
