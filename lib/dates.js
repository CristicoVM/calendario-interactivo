// Utilidades de fecha. Todas las fechas de registro se guardan como 'YYYY-MM-DD'
// en la zona horaria local del dispositivo, para que "hoy" sea el día del usuario.

const pad = (n) => String(n).padStart(2, '0');

export function toISODate(date = new Date()) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function todayISO() {
    return toISODate(new Date());
}

/** Convierte 'YYYY-MM-DD' en un Date local a mediodía (evita saltos por cambio de horario). */
export function fromISODate(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function isValidISODate(iso) {
    if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
    const d = fromISODate(iso);
    return toISODate(d) === iso;
}

export function addDays(iso, days) {
    const d = fromISODate(iso);
    d.setDate(d.getDate() + days);
    return toISODate(d);
}

export function diffDays(a, b) {
    // b - a en días
    return Math.round((fromISODate(b) - fromISODate(a)) / 86400000);
}

/** Lista de fechas ISO desde start hasta end (inclusive). */
export function dateRange(start, end) {
    const out = [];
    if (start > end) return out;
    let cur = start;
    while (cur <= end) {
        out.push(cur);
        cur = addDays(cur, 1);
    }
    return out;
}

/** Lunes de la semana de la fecha dada (semana ISO, empieza en lunes). */
export function startOfWeek(iso) {
    const d = fromISODate(iso);
    const dow = (d.getDay() + 6) % 7; // 0 = lunes
    return addDays(iso, -dow);
}

export function startOfMonth(iso) {
    return iso.slice(0, 8) + '01';
}

export function daysInMonth(year, monthIndex) {
    return new Date(year, monthIndex + 1, 0).getDate();
}

/** Matriz de semanas (lunes a domingo) que cubre el mes. Cada celda es ISO o null. */
export function monthGrid(year, monthIndex) {
    const first = new Date(year, monthIndex, 1, 12);
    const offset = (first.getDay() + 6) % 7;
    const total = daysInMonth(year, monthIndex);
    const cells = [];
    for (let i = 0; i < offset; i++) cells.push(null);
    for (let day = 1; day <= total; day++) cells.push(toISODate(new Date(year, monthIndex, day, 12)));
    while (cells.length % 7 !== 0) cells.push(null);
    const weeks = [];
    for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
    return weeks;
}

export function ageFromBirthDate(birthISO, refISO = todayISO()) {
    if (!isValidISODate(birthISO)) return null;
    const b = fromISODate(birthISO);
    const r = fromISODate(refISO);
    let age = r.getFullYear() - b.getFullYear();
    const m = r.getMonth() - b.getMonth();
    if (m < 0 || (m === 0 && r.getDate() < b.getDate())) age--;
    return age;
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export const WEEKDAY_SHORT = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

export function monthName(monthIndex) {
    return MONTHS[monthIndex];
}

/** "lunes, 8 de diciembre" */
export function formatLong(iso) {
    const d = fromISODate(iso);
    return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()]}`;
}

/** "8 dic" */
export function formatShort(iso) {
    const d = fromISODate(iso);
    return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
}

/** Etiqueta relativa: Hoy / Ayer / Mañana o fecha larga. */
export function relativeLabel(iso, ref = todayISO()) {
    const diff = diffDays(ref, iso);
    if (diff === 0) return 'Hoy';
    if (diff === -1) return 'Ayer';
    if (diff === 1) return 'Mañana';
    const s = formatLong(iso);
    return s.charAt(0).toUpperCase() + s.slice(1);
}
