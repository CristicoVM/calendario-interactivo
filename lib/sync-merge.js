// Fusión de estados entre dispositivos.
//
// Cada elemento sincronizable tiene una clave (p. ej. "meal:<id>", "weight:<fecha>",
// "profile") y una marca de tiempo en `state.clock[clave] = { t, del }`.
// `stampChanges` actualiza esas marcas comparando el estado anterior con el nuevo
// tras cada cambio local, y `mergeStates` combina dos estados elemento a elemento:
// gana la versión con la marca más reciente; un borrado (del: true) más reciente
// que la última edición elimina el elemento en ambos lados.

const COLLECTIONS = [
    { field: 'meals', prefix: 'meal', id: (x) => x.id },
    { field: 'workouts', prefix: 'workout', id: (x) => x.id },
    { field: 'customFoods', prefix: 'food', id: (x) => x.id },
    { field: 'analyses', prefix: 'analysis', id: (x) => x.id },
    { field: 'weights', prefix: 'weight', id: (x) => x.date }
];
const SINGLETONS = ['profile', 'settings'];
const TOMBSTONE_TTL_MS = 180 * 24 * 3600 * 1000;

const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);

function indexBy(list, idFn) {
    const map = new Map();
    for (const item of list ?? []) map.set(idFn(item), item);
    return map;
}

/** Devuelve `next` con `clock` actualizado para todo lo que cambió respecto a `prev`. */
export function stampChanges(prev, next, now = Date.now()) {
    if (!prev || !next || prev === next) return next;
    const clock = { ...(next.clock ?? prev.clock ?? {}) };
    let changed = false;
    const mark = (key, del = false) => {
        clock[key] = del ? { t: now, del: true } : { t: now };
        changed = true;
    };

    for (const { field, prefix, id } of COLLECTIONS) {
        if (prev[field] === next[field]) continue;
        const before = indexBy(prev[field], id);
        const after = indexBy(next[field], id);
        for (const [k, item] of after) {
            const old = before.get(k);
            if (old !== item && !same(old, item)) mark(`${prefix}:${k}`);
        }
        for (const k of before.keys()) if (!after.has(k)) mark(`${prefix}:${k}`, true);
    }

    if (prev.water !== next.water) {
        const keys = new Set([...Object.keys(prev.water ?? {}), ...Object.keys(next.water ?? {})]);
        for (const d of keys) {
            const a = prev.water?.[d];
            const b = next.water?.[d];
            if (a !== b) mark(`water:${d}`, b == null);
        }
    }

    for (const s of SINGLETONS) if (!same(prev[s], next[s])) mark(s, next[s] == null);

    return changed ? { ...next, clock } : next;
}

/** Marca todo el contenido de un estado con la misma hora (p. ej. al importar una copia). */
export function stampAll(state, now = Date.now()) {
    return stampChanges({ ...emptyLike(state), clock: state.clock ?? {} }, state, now);
}

function emptyLike(state) {
    const out = { ...state, profile: null, settings: null, water: {} };
    for (const { field } of COLLECTIONS) out[field] = [];
    return out;
}

const tOf = (clock, key) => clock?.[key]?.t ?? 0;

/**
 * Combina dos estados. Es conmutativa salvo empates exactos de marca de tiempo,
 * que se resuelven de forma determinista a favor de `remote`.
 */
export function mergeStates(local, remote, now = Date.now()) {
    if (!remote) return local;
    if (!local) return remote;
    const lc = local.clock ?? {};
    const rc = remote.clock ?? {};
    const clock = {};
    const out = { ...local };

    const pick = (key) => {
        const a = lc[key];
        const b = rc[key];
        const winner = tOf(lc, key) > tOf(rc, key) ? 'local' : 'remote';
        const entry = winner === 'local' ? a : b;
        if (entry) clock[key] = entry;
        return winner;
    };

    for (const { field, prefix, id } of COLLECTIONS) {
        const L = indexBy(local[field], id);
        const R = indexBy(remote[field], id);
        const keys = new Set([...L.keys(), ...R.keys()]);
        for (const k of Object.keys(lc)) if (k.startsWith(`${prefix}:`)) keys.add(k.slice(prefix.length + 1));
        for (const k of Object.keys(rc)) if (k.startsWith(`${prefix}:`)) keys.add(k.slice(prefix.length + 1));
        const result = [];
        for (const k of keys) {
            const key = `${prefix}:${k}`;
            const winner = pick(key);
            let item = winner === 'local' ? L.get(k) : R.get(k);
            // Sin marca en ninguno de los dos lados (datos anteriores a la sincronización): se conserva lo que haya.
            if (!lc[key] && !rc[key]) item = R.get(k) ?? L.get(k);
            if (clock[key]?.del) item = undefined;
            if (item) result.push(item);
        }
        out[field] = result;
    }
    out.weights = [...out.weights].sort((a, b) => a.date.localeCompare(b.date));
    out.analyses = [...out.analyses].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '')).slice(0, 20);

    const water = {};
    const wkeys = new Set([
        ...Object.keys(local.water ?? {}),
        ...Object.keys(remote.water ?? {}),
        ...Object.keys(lc).filter((k) => k.startsWith('water:')).map((k) => k.slice(6)),
        ...Object.keys(rc).filter((k) => k.startsWith('water:')).map((k) => k.slice(6))
    ]);
    for (const d of wkeys) {
        const key = `water:${d}`;
        const winner = pick(key);
        let v = winner === 'local' ? local.water?.[d] : remote.water?.[d];
        if (!lc[key] && !rc[key]) v = remote.water?.[d] ?? local.water?.[d];
        if (clock[key]?.del) v = undefined;
        if (v != null) water[d] = v;
    }
    out.water = water;

    for (const s of SINGLETONS) {
        const winner = pick(s);
        if (!lc[s] && !rc[s]) out[s] = remote[s] ?? local[s];
        else out[s] = winner === 'local' ? local[s] : remote[s];
    }
    if (out.settings == null) out.settings = local.settings ?? remote.settings;

    out.clock = pruneClock(clock, now);
    return out;
}

/** Elimina marcas de borrado antiguas para que el reloj no crezca sin límite. */
export function pruneClock(clock, now = Date.now()) {
    const out = {};
    for (const [k, v] of Object.entries(clock ?? {})) {
        if (v?.del && now - v.t > TOMBSTONE_TTL_MS) continue;
        out[k] = v;
    }
    return out;
}

// Serialización canónica: claves ordenadas y colecciones ordenadas por su clave, para
// que dos estados con el mismo contenido den la misma huella aunque el orden difiera.
function canonical(value) {
    if (Array.isArray(value)) {
        const items = value.map(canonical);
        if (value.every((x) => x && typeof x === 'object' && !Array.isArray(x) && (x.id != null || x.date != null))) {
            const key = (x) => String(x.id ?? x.date);
            const order = value.map((x, i) => [key(x), i]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
            return order.map(([, i]) => items[i]);
        }
        return items;
    }
    if (value && typeof value === 'object') {
        const out = {};
        for (const k of Object.keys(value).sort()) if (value[k] !== undefined) out[k] = canonical(value[k]);
        return out;
    }
    return value;
}

/** Huella estable del contenido (independiente del orden) para saber si dos estados son iguales. */
export function contentHash(state) {
    if (!state) return '';
    const s = JSON.stringify(canonical(state));
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return `${s.length}:${(h >>> 0).toString(36)}`;
}
