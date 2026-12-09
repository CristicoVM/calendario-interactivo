// Figura 3D articulada para demostrar ejercicios. Todo es geometría procedural
// (sin modelos externos): un esqueleto de grupos de three.js con formas
// básicas para el cuerpo y elipsoides para los músculos, que se pueden
// resaltar en rojo (principales) o en tono suave (secundarios).
//
// Convenciones: Y hacia arriba, la figura mira hacia +Z y su lado izquierdo
// está en +X. Unidades en metros (≈1,78 m de altura).

import * as THREE from 'three';

export const DIM = {
    pelvisY: 0.97,
    lumbar: 0.1,
    chest: 0.16,
    shoulderY: 0.22,
    shoulderX: 0.2,
    neck: 0.27,
    upperArm: 0.3,
    forearm: 0.26,
    hipX: 0.095,
    hipY: -0.04,
    thigh: 0.43,
    shin: 0.42,
    ankleH: 0.075
};

export const MUSCLE_KEYS = [
    'chest',
    'deltFront',
    'deltSide',
    'deltRear',
    'traps',
    'upperBack',
    'lats',
    'lowerBack',
    'biceps',
    'triceps',
    'forearms',
    'abs',
    'obliques',
    'glutes',
    'quads',
    'hamstrings',
    'adductors',
    'calves'
];

const COLORS = {
    body: 0xdde1e7,
    muscle: 0xcfd4dc,
    primary: 0xe0442f,
    secondary: 0xf2a08c,
    face: 0xb9bfc8
};

function ellipsoidGeometry() {
    return new THREE.SphereGeometry(1, 28, 18);
}

/**
 * Crea la figura. Devuelve { root, joints, muscles, setHighlight, dispose }.
 * joints: mapa nombre → THREE.Group (pelvis, spine, chest, neck, head,
 * shoulderL/R, elbowL/R, wristL/R, hipL/R, kneeL/R, ankleL/R).
 */
export function createFigure() {
    const geo = { sphere: ellipsoidGeometry() };
    const mats = {
        body: new THREE.MeshStandardMaterial({ color: COLORS.body, roughness: 0.62, metalness: 0.02 }),
        face: new THREE.MeshStandardMaterial({ color: COLORS.face, roughness: 0.7 })
    };
    const muscleMats = {};
    const muscles = {};
    const disposables = [geo.sphere, mats.body, mats.face];

    const joints = {};
    const root = new THREE.Group();
    root.name = 'figure';

    const group = (name, parent, x = 0, y = 0, z = 0) => {
        const g = new THREE.Group();
        g.name = name;
        g.position.set(x, y, z);
        parent.add(g);
        joints[name] = g;
        return g;
    };

    const ell = (parent, [x, y, z], [sx, sy, sz], { mat = mats.body, rot = [0, 0, 0] } = {}) => {
        const m = new THREE.Mesh(geo.sphere, mat);
        m.position.set(x, y, z);
        m.scale.set(sx, sy, sz);
        m.rotation.set(rot[0], rot[1], rot[2]);
        m.castShadow = true;
        m.receiveShadow = true;
        parent.add(m);
        return m;
    };

    const capsule = (parent, length, radius, { y0 = 0, mat = mats.body } = {}) => {
        const g = new THREE.CapsuleGeometry(radius, Math.max(0.001, length - radius * 2), 6, 16);
        disposables.push(g);
        const m = new THREE.Mesh(g, mat);
        m.position.y = y0 - length / 2;
        m.castShadow = true;
        m.receiveShadow = true;
        parent.add(m);
        return m;
    };

    const muscle = (key, parent, pos, scale, rot) => {
        if (!muscleMats[key]) {
            muscleMats[key] = new THREE.MeshStandardMaterial({ color: COLORS.muscle, roughness: 0.55, metalness: 0.02 });
            disposables.push(muscleMats[key]);
        }
        const m = ell(parent, pos, scale, { mat: muscleMats[key], rot });
        (muscles[key] ??= []).push(m);
        return m;
    };

    // ——— Tronco ———
    const pelvis = group('pelvis', root, 0, DIM.pelvisY, 0);
    ell(pelvis, [0, 0, 0], [0.165, 0.1, 0.11]);
    const spine = group('spine', pelvis, 0, DIM.lumbar, 0);
    ell(spine, [0, 0.05, 0], [0.145, 0.13, 0.095]);
    const chest = group('chest', spine, 0, DIM.chest, 0);
    ell(chest, [0, 0.1, -0.005], [0.18, 0.16, 0.115]);
    ell(chest, [0, 0.2, -0.015], [0.2, 0.055, 0.085]);
    const neck = group('neck', chest, 0, DIM.neck, -0.01);
    capsule(neck, 0.11, 0.048, { y0: 0.08 });
    const head = group('head', neck, 0, 0.1, 0.005);
    ell(head, [0, 0.05, 0], [0.093, 0.115, 0.105]);
    ell(head, [0, 0.03, 0.098], [0.018, 0.028, 0.02], { mat: mats.face }); // nariz: indica hacia dónde mira
    ell(head, [0.09, 0.045, -0.005], [0.014, 0.026, 0.02], { mat: mats.face });
    ell(head, [-0.09, 0.045, -0.005], [0.014, 0.026, 0.02], { mat: mats.face });
    ell(head, [0, -0.03, 0.04], [0.065, 0.045, 0.06]); // mandíbula

    // Músculos del tronco
    for (const s of [1, -1]) {
        muscle('chest', chest, [0.082 * s, 0.135, 0.083], [0.088, 0.068, 0.042], [0.25, 0, 0.18 * s]);
        muscle('traps', chest, [0.075 * s, 0.235, -0.035], [0.085, 0.05, 0.06], [0, 0, -0.35 * s]);
        muscle('lats', chest, [0.125 * s, 0.05, -0.05], [0.065, 0.135, 0.065], [0.1, 0, 0.28 * s]);
        muscle('upperBack', chest, [0.055 * s, 0.14, -0.095], [0.06, 0.08, 0.035]);
        muscle('lowerBack', spine, [0.042 * s, 0.07, -0.075], [0.035, 0.11, 0.035]);
        muscle('obliques', spine, [0.118 * s, 0.07, 0.025], [0.038, 0.095, 0.07]);
        muscle('glutes', pelvis, [0.07 * s, -0.035, -0.075], [0.085, 0.09, 0.07]);
        for (const [i, y] of [0.02, 0.075, 0.13].entries()) {
            muscle('abs', spine, [0.032 * s, y, 0.083 - i * 0.002], [0.03, 0.028, 0.02]);
        }
    }
    muscle('abs', chest, [0, 0.0, 0.09], [0.06, 0.03, 0.02]);

    // ——— Brazos y piernas ———
    for (const [side, s] of [
        ['L', 1],
        ['R', -1]
    ]) {
        const shoulder = group(`shoulder${side}`, chest, DIM.shoulderX * s, DIM.shoulderY, -0.01);
        capsule(shoulder, DIM.upperArm, 0.043);
        muscle('deltFront', shoulder, [0.012 * s, -0.035, 0.045], [0.042, 0.075, 0.035], [-0.2, 0, 0]);
        muscle('deltSide', shoulder, [0.042 * s, -0.04, 0], [0.038, 0.08, 0.048]);
        muscle('deltRear', shoulder, [0.012 * s, -0.035, -0.045], [0.042, 0.075, 0.035], [0.2, 0, 0]);
        muscle('biceps', shoulder, [0, -0.165, 0.028], [0.04, 0.095, 0.04]);
        muscle('triceps', shoulder, [0, -0.15, -0.03], [0.045, 0.11, 0.042]);

        const elbow = group(`elbow${side}`, shoulder, 0, -DIM.upperArm, 0);
        capsule(elbow, DIM.forearm, 0.036);
        muscle('forearms', elbow, [0, -0.085, 0.004], [0.043, 0.1, 0.04]);
        const wrist = group(`wrist${side}`, elbow, 0, -DIM.forearm, 0);
        ell(wrist, [0, -0.045, 0], [0.028, 0.055, 0.04]);

        const hip = group(`hip${side}`, pelvis, DIM.hipX * s, DIM.hipY, 0);
        capsule(hip, DIM.thigh, 0.068);
        muscle('quads', hip, [0.008 * s, -0.2, 0.032], [0.07, 0.185, 0.06]);
        muscle('hamstrings', hip, [0, -0.22, -0.038], [0.06, 0.175, 0.052]);
        muscle('adductors', hip, [-0.035 * s, -0.12, 0.002], [0.04, 0.12, 0.05]);

        const knee = group(`knee${side}`, hip, 0, -DIM.thigh, 0);
        capsule(knee, DIM.shin, 0.046);
        muscle('calves', knee, [0, -0.12, -0.035], [0.05, 0.115, 0.048]);
        const ankle = group(`ankle${side}`, knee, 0, -DIM.shin, 0);
        ell(ankle, [0, -0.045, 0.06], [0.045, 0.035, 0.12]);
    }

    function setHighlight(primary = [], secondary = []) {
        const p = new Set(primary);
        const s = new Set(secondary);
        for (const [key, mat] of Object.entries(muscleMats)) {
            const color = p.has(key) ? COLORS.primary : s.has(key) ? COLORS.secondary : COLORS.muscle;
            mat.color.setHex(color);
            mat.emissive.setHex(p.has(key) ? 0x3a0703 : 0x000000);
        }
    }

    // Ángulos de reposo (para poder volver al estado neutro)
    for (const g of Object.values(joints)) g.userData.rest = g.position.clone();

    return {
        root,
        joints,
        muscles,
        setHighlight,
        dispose() {
            for (const d of disposables) d.dispose();
        }
    };
}
