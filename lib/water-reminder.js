// Recordatorios de agua: cada cuánto avisar, cuánto beber y en qué horario.

export const DEFAULT_WATER_REMINDER = { enabled: false, everyMin: 60, ml: 250, from: '08:00', to: '22:00' };
export const REMINDER_EVERY = [30, 45, 60, 90, 120];
export const REMINDER_ML = [150, 200, 250, 300, 400, 500];

const minutesOf = (hhmm) => {
    const [h, m] = String(hhmm).split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
};

export function waterReminderConfig(settings) {
    return { ...DEFAULT_WATER_REMINDER, ...(settings?.waterReminder ?? {}) };
}

/** ¿Toca avisar ahora? `lastAt`: último aviso (ms) en este dispositivo. */
export function reminderDue(cfg, { now = new Date(), lastAt = 0, drankMl = 0, goalMl = 2000 } = {}) {
    if (!cfg.enabled) return false;
    if (drankMl >= goalMl) return false;
    const mins = now.getHours() * 60 + now.getMinutes();
    const from = minutesOf(cfg.from);
    const to = minutesOf(cfg.to);
    const inWindow = from <= to ? mins >= from && mins < to : mins >= from || mins < to;
    if (!inWindow) return false;
    return now.getTime() - lastAt >= cfg.everyMin * 60_000;
}

/** Cuántos avisos caben en el horario y cuánto se bebería con ellos. */
export function reminderPlan(cfg, goalMl) {
    const from = minutesOf(cfg.from);
    let to = minutesOf(cfg.to);
    if (to <= from) to += 24 * 60;
    const count = Math.floor((to - from) / cfg.everyMin);
    return { count, totalMl: count * cfg.ml, coversGoal: count * cfg.ml >= goalMl };
}
