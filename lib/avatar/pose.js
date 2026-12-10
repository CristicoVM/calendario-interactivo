// Poses y animaciones: datos puros (ángulos en grados) e interpolación.
// No depende de three.js para poder probarse en Node.
//
// Una pose es { root?: { pos?: [x,y,z], rot?: [x,y,z] }, j: { joint: [x,y,z] } }.
// Las claves sin lado ('shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle')
// se aplican a los dos lados, reflejando Y y Z para el derecho. Las claves
// con lado ('shoulderL', 'kneeR'…) sobrescriben solo ese lado.
//
// Signos (figura mirando a +Z): en hombro, codo y cadera, X negativo lleva
// el segmento hacia delante (flexión); en rodilla, X positivo la dobla. En
// columna (spine/chest/neck), X positivo inclina hacia delante. Z positivo
// en el hombro izquierdo lo abre hacia fuera (abducción).

export const SIDED = ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle'];
export const CENTRAL = ['spine', 'chest', 'neck', 'head'];
export const JOINTS = [...CENTRAL, ...SIDED.flatMap((j) => [`${j}L`, `${j}R`])];

/** Expande una pose de autor a ángulos por articulación (grados). */
export function expandPose(pose = {}) {
    const out = {};
    for (const j of JOINTS) out[j] = [0, 0, 0];
    const src = pose.j ?? {};
    for (const [k, v] of Object.entries(src)) {
        if (SIDED.includes(k)) {
            out[`${k}L`] = [...v];
            out[`${k}R`] = [v[0], -v[1], -v[2]];
        }
    }
    for (const [k, v] of Object.entries(src)) {
        if (!SIDED.includes(k) && k in out) out[k] = [...v];
    }
    // Desplazamientos opcionales de articulaciones (p. ej. encoger hombros)
    const o = {};
    for (const [k, v] of Object.entries(pose.o ?? {})) {
        if (SIDED.includes(k)) {
            o[`${k}L`] = [...v];
            o[`${k}R`] = [-v[0], v[1], v[2]];
        } else o[k] = [...v];
    }
    return {
        root: { pos: pose.root?.pos ?? [0, 0, 0], rot: pose.root?.rot ?? [0, 0, 0] },
        j: out,
        o
    };
}

const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** Interpola dos poses expandidas. */
export function blendPoses(a, b, t) {
    const j = {};
    for (const k of JOINTS) j[k] = lerp3(a.j[k], b.j[k], t);
    const o = {};
    for (const k of new Set([...Object.keys(a.o ?? {}), ...Object.keys(b.o ?? {})])) o[k] = lerp3(a.o?.[k] ?? [0, 0, 0], b.o?.[k] ?? [0, 0, 0], t);
    return { root: { pos: lerp3(a.root.pos, b.root.pos, t), rot: lerp3(a.root.rot, b.root.rot, t) }, j, o };
}

const ease = (t) => 0.5 - Math.cos(Math.PI * t) / 2;

/**
 * Progreso de una repetición en [0,1] a partir de la fase del ciclo [0,1):
 * fase concéntrica (subida) más rápida, pausa arriba, excéntrica (bajada)
 * controlada y pausa abajo.
 */
export function repProgress(phase) {
    const p = ((phase % 1) + 1) % 1;
    if (p < 0.35) return ease(p / 0.35);
    if (p < 0.45) return 1;
    if (p < 0.9) return ease(1 - (p - 0.45) / 0.45);
    return 0;
}

/** Pose de una animación en una fase dada. Acepta 2 o más fotogramas clave. */
export function poseAt(anim, phase) {
    const keys = anim._expanded ?? (anim._expanded = anim.keys.map(expandPose));
    const t = repProgress(phase);
    if (keys.length === 1) return keys[0];
    const seg = t * (keys.length - 1);
    const i = Math.min(keys.length - 2, Math.floor(seg));
    return blendPoses(keys[i], keys[i + 1], seg - i);
}
