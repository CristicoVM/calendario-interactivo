// Animaciones de ejercicios: dos (o más) poses clave por movimiento, los
// accesorios que se dibujan y cómo se ancla la figura (pies al suelo, manos
// a una barra, o posición libre). Ver convenciones de signos en pose.js.

// ——— Ayudas para escribir poses ———

/** Fusiona poses parciales (las articulaciones posteriores sobrescriben). */
function P(...parts) {
    const out = { root: {}, j: {}, o: {} };
    for (const p of parts) {
        if (!p) continue;
        if (p.root?.pos) out.root.pos = p.root.pos;
        if (p.root?.rot) out.root.rot = p.root.rot;
        Object.assign(out.j, p.j ?? {});
        Object.assign(out.o, p.o ?? {});
    }
    return out;
}

/**
 * Postura en términos "del mundo" (grados respecto a la vertical):
 *  T: inclinación del tronco hacia delante; thigh: muslo hacia delante;
 *  shin: tibia inclinada (rodilla adelantada); arms: brazos hacia delante
 *  (0 = colgando). Calcula los ángulos relativos de cada articulación y
 *  mantiene la cabeza alineada y los pies planos.
 */
function stance({ T = 0, thigh = 0, shin = 0, arms = null, spine = 0, chest = 0, head = null, L = null, R = null, flatFeet = true }) {
    const j = {};
    const leg = (th, sh) => ({ hip: [-th - T, 0, 0], knee: [th + sh, 0, 0], ankle: [flatFeet ? -sh : 0, 0, 0] });
    const both = leg(thigh, shin);
    j.hip = both.hip;
    j.knee = both.knee;
    j.ankle = both.ankle;
    if (L) {
        const l = leg(L.thigh ?? thigh, L.shin ?? shin);
        j.hipL = l.hip;
        j.kneeL = l.knee;
        j.ankleL = L.ankle ?? l.ankle;
    }
    if (R) {
        const r = leg(R.thigh ?? thigh, R.shin ?? shin);
        j.hipR = r.hip;
        j.kneeR = r.knee;
        j.ankleR = R.ankle ?? r.ankle;
    }
    j.spine = [spine, 0, 0];
    j.chest = [chest, 0, 0];
    j.neck = [head ?? -(T + spine + chest) * 0.45, 0, 0];
    if (arms != null) j.shoulder = [-arms - T - spine - chest, 0, 6];
    return { root: { rot: [T, 0, 0] }, j };
}

/** Ángulo del hombro para que el brazo apunte `deg` hacia delante en el mundo. */
const armFwd = (deg, T = 0, extra = 0) => -deg - T - extra;

// Escenarios reutilizables (dimensiones en metros: [ancho, alto, fondo], centro)
const box = (size, pos, rot, color) => ({ type: 'box', size, pos, rot, color });
const bench = (z = -0.2, len = 1.15, h = 0.44) => [
    box([0.3, 0.06, len], [0, h - 0.03, z]),
    box([0.06, h - 0.06, 0.06], [0, (h - 0.06) / 2, z - len / 2 + 0.12], null, 'frame'),
    box([0.06, h - 0.06, 0.06], [0, (h - 0.06) / 2, z + len / 2 - 0.12], null, 'frame')
];
const seat = (h = 0.46, z = -0.02) => [box([0.4, 0.07, 0.4], [0, h - 0.035, z]), box([0.07, h - 0.07, 0.07], [0, (h - 0.07) / 2, z], null, 'frame')];
const backrest = (z = -0.26, angle = -6, y = 0.82) => box([0.38, 0.72, 0.07], [0, y, z], [angle, 0, 0]);

// Sentado en banco o máquina: pelvis apoyada a 0,46 m.
const SEATED = (T = 0, extra = {}, { seatH = 0.46, z = -0.02 } = {}) => {
    const r = (T * Math.PI) / 180;
    return P(stance({ T, thigh: 90, shin: 0, ...extra }), { root: { pos: [0, seatH + 0.075 - 0.97 * Math.cos(r), z - 0.97 * Math.sin(r)], rot: [T, 0, 0] } });
};

// Tumbado boca arriba sobre banco plano (cabeza hacia −Z, cara hacia arriba).
const SUPINE_BENCH = { root: { pos: [0, 0.6, 1.0], rot: [-90, 0, 0] }, j: { hip: [38, 0, 0], knee: [68, 0, 0], ankle: [-15, 0, 0], neck: [6, 0, 0] } };
const SUPINE_CAM = { camY: 0.55, camZ: -0.05, camDist: 3.6 };

export const ANIMATIONS = {
    // ——————————————— HOMBRO ———————————————
    'lateral-raise': {
        keys: [{ j: { shoulder: [-8, 0, 8], elbow: [-12, 0, 0] } }, { j: { shoulder: [-12, 0, 86], elbow: [-14, 0, 0] } }],
        props: [{ type: 'dumbbell', hand: 'both', axis: 'z' }],
        view: 'front'
    },
    'lateral-raise-cable': {
        keys: [{ j: { shoulderL: [-10, 0, -12], elbowL: [-10, 0, 0], shoulderR: [0, 0, 10] } }, { j: { shoulderL: [-12, 0, 82], elbowL: [-14, 0, 0], shoulderR: [0, 0, 10] } }],
        props: [{ type: 'cable', from: [-0.62, 0.12, 0.05], to: 'handL', towerOffset: -0.12 }],
        view: 'front'
    },
    'front-raise': {
        keys: [{ j: { shoulder: [-6, 0, 6], elbow: [-8, 0, 0] } }, { j: { shoulder: [-88, 0, 8], elbow: [-8, 0, 0] } }],
        props: [{ type: 'dumbbell', hand: 'both', axis: 'x' }],
        view: 'diag'
    },
    'overhead-press': {
        keys: [{ j: { shoulder: [-40, 0, 62], elbow: [-150, 0, 0], neck: [-6, 0, 0] } }, { j: { shoulder: [-12, 0, 168], elbow: [-8, 0, 0] } }],
        props: [{ type: 'barbell', length: 1.5, plateR: 0.19 }],
        view: 'diag'
    },
    'db-shoulder-press': {
        keys: [P(SEATED(-4), { j: { shoulder: [-12, 0, 82], elbow: [0, 0, 92] } }), P(SEATED(-4), { j: { shoulder: [-6, 0, 162], elbow: [0, 0, 14] } })],
        props: [{ type: 'dumbbell', hand: 'both', axis: 'x' }, ...seat(), backrest()],
        anchor: 'none',
        view: 'front',
        camY: 0.95
    },
    'rear-delt-fly': {
        keys: [P(stance({ T: 62, thigh: 18, shin: 14, arms: 0 }), { j: { elbow: [-14, 0, 0] } }), P(stance({ T: 62, thigh: 18, shin: 14 }), { j: { shoulder: [armFwd(0, 62), 0, 82], elbow: [-16, 0, 0] } })],
        props: [{ type: 'dumbbell', hand: 'both', axis: 'z' }],
        view: 'diag'
    },
    'face-pull': {
        keys: [{ j: { shoulder: [-84, 0, 14], elbow: [-4, 0, 0] } }, { j: { shoulder: [-6, 34, 86], elbow: [0, 0, 110] } }],
        props: [{ type: 'cable', from: [0, 1.62, 1.05], to: 'hands', handle: 'rope', towerOffset: 0.08 }],
        view: 'diag'
    },
    shrug: {
        keys: [{ j: { shoulder: [-4, 0, 6] } }, { j: { shoulder: [-4, 0, 6] }, o: { shoulder: [0, 0.055, -0.01] } }],
        props: [{ type: 'dumbbell', hand: 'both', axis: 'z' }],
        view: 'front',
        duration: 2.6
    },

    // ——————————————— PECHO ———————————————
    'bench-press': {
        keys: [P(SUPINE_BENCH, { j: { shoulder: [14, 0, 66], elbow: [-96, 0, 0] } }), P(SUPINE_BENCH, { j: { shoulder: [-86, 0, 14], elbow: [-4, 0, 0] } })],
        props: [{ type: 'barbell' }, ...bench(-0.25, 1.15)],
        anchor: 'none',
        ...SUPINE_CAM
    },
    'db-bench-press': {
        keys: [P(SUPINE_BENCH, { j: { shoulder: [16, 0, 62], elbow: [-96, 0, 0] } }), P(SUPINE_BENCH, { j: { shoulder: [-86, 0, 8], elbow: [-4, 0, 0] } })],
        props: [{ type: 'dumbbell', hand: 'both', axis: 'z' }, ...bench(-0.25, 1.15)],
        anchor: 'none',
        ...SUPINE_CAM
    },
    'incline-db-press': {
        keys: [
            P(SEATED(-38, {}, { z: 0.02 }), { j: { shoulder: [10, 0, 62], elbow: [-96, 0, 0] } }),
            P(SEATED(-38, {}, { z: 0.02 }), { j: { shoulder: [-92, 0, 10], elbow: [-4, 0, 0] } })
        ],
        props: [{ type: 'dumbbell', hand: 'both', axis: 'z' }, ...seat(0.46, 0), box([0.36, 0.95, 0.07], [0, 0.82, -0.3], [-38, 0, 0])],
        anchor: 'none',
        camY: 0.85
    },
    'db-fly': {
        keys: [P(SUPINE_BENCH, { j: { shoulder: [12, 0, 82], elbow: [-22, 0, 0] } }), P(SUPINE_BENCH, { j: { shoulder: [-84, 0, 10], elbow: [-18, 0, 0] } })],
        props: [{ type: 'dumbbell', hand: 'both', axis: 'z' }, ...bench(-0.25, 1.15)],
        anchor: 'none',
        ...SUPINE_CAM
    },
    'cable-crossover': {
        keys: [
            P(stance({ T: 14, thigh: 8, shin: 6 }), { j: { shoulder: [-34, 0, 78], elbow: [-16, 0, 0] } }),
            P(stance({ T: 14, thigh: 8, shin: 6 }), { j: { shoulder: [-58, -32, 16], elbow: [-14, 0, 0] } })
        ],
        props: [
            { type: 'cable', from: [0.78, 1.95, -0.15], to: 'handL', towerOffset: -0.08 },
            { type: 'cable', from: [-0.78, 1.95, -0.15], to: 'handR', towerOffset: -0.08 }
        ],
        view: 'diag',
        camDist: 4.4
    },
    'chest-press-machine': {
        keys: [P(SEATED(-6), { j: { shoulder: [0, 24, 72], elbow: [-88, 0, 0] } }), P(SEATED(-6), { j: { shoulder: [-84, 0, 14], elbow: [-6, 0, 0] } })],
        props: [...seat(), backrest()],
        anchor: 'none',
        camY: 0.95
    },
    'pec-deck': {
        keys: [P(SEATED(-6), { j: { shoulder: [0, 34, 84], elbow: [0, 0, 88] } }), P(SEATED(-6), { j: { shoulder: [0, -58, 84], elbow: [0, 0, 88] } })],
        props: [...seat(), backrest()],
        anchor: 'none',
        view: 'diag',
        camY: 1
    },
    'push-up': {
        grip: 0,
        keys: [
            { root: { rot: [66, 0, 0] }, j: { shoulder: [-66, 0, 8], neck: [-20, 0, 0], ankle: [30, 0, 0] } },
            { root: { rot: [80, 0, 0] }, j: { shoulder: [-8, 0, 44], elbow: [-84, 0, 0], neck: [-24, 0, 0], ankle: [30, 0, 0] } }
        ],
        anchor: 'ground',
        view: 'side',
        camY: 0.4,
        camZ: 0.75,
        camDist: 3.4
    },
    dips: {
        keys: [
            P(stance({ T: 12, thigh: -10, shin: -60, flatFeet: false }), { j: { shoulder: [-10, 0, 14], elbow: [0, 0, 0] } }),
            P(stance({ T: 24, thigh: -10, shin: -60, flatFeet: false }), { j: { shoulder: [62, 0, 14], elbow: [-88, 0, 0] } })
        ],
        anchor: 'hands',
        handsAt: [0, 1.22, 0.02],
        props: [{ type: 'bar', axis: 'z', length: 0.8, pos: [0.27, 1.2, 0.02], posts: [[0.27, 1.2, -0.3]] }, { type: 'bar', axis: 'z', length: 0.8, pos: [-0.27, 1.2, 0.02], posts: [[-0.27, 1.2, -0.3]] }],
        view: 'side',
        camY: 1.05
    },

    // ——————————————— ESPALDA ———————————————
    'pull-up': {
        keys: [{ j: { shoulder: [-6, 0, 162], elbow: [0, 0, 0], knee: [28, 0, 0], hip: [-8, 0, 0] } }, { j: { shoulder: [10, 0, 52], elbow: [0, 0, 120], knee: [28, 0, 0], hip: [-8, 0, 0], neck: [-8, 0, 0] } }],
        anchor: 'hands',
        handsAt: [0, 2.2, 0],
        props: [{ type: 'bar', length: 1.4, pos: [0, 2.2, 0], posts: [[0.7, 2.2, 0], [-0.7, 2.2, 0]] }],
        view: 'diag',
        camY: 1.35,
        camDist: 4.6
    },
    'lat-pulldown': {
        keys: [P(SEATED(-8), { j: { shoulder: [-12, 0, 156], elbow: [0, 0, 4] } }), P(SEATED(-14), { j: { shoulder: [6, 0, 50], elbow: [0, 0, 112] } })],
        props: [{ type: 'cable', from: [0, 2.3, 0.1], to: 'hands', handle: 'bar', towerOffset: -0.45 }, ...seat(), box([0.42, 0.08, 0.12], [0, 0.66, 0.3], null)],
        anchor: 'none',
        view: 'diag',
        camY: 1.15,
        camDist: 4.4
    },
    'barbell-row': {
        keys: [P(stance({ T: 52, thigh: 22, shin: 14, arms: 0 }), { j: { shoulder: [armFwd(0, 52), 0, 10] } }), P(stance({ T: 50, thigh: 22, shin: 14 }), { j: { shoulder: [24, 0, 16], elbow: [-98, 0, 0] } })],
        props: [{ type: 'barbell' }],
        view: 'side'
    },
    'db-row': {
        keys: [
            P(stance({ T: 72, L: { thigh: 30, shin: 0 }, R: { thigh: -6, shin: 0 } }), { j: { shoulderL: [armFwd(0, 72), 0, 4], shoulderR: [armFwd(12, 72), 0, 4] } }),
            P(stance({ T: 72, L: { thigh: 30, shin: 0 }, R: { thigh: -6, shin: 0 } }), { j: { shoulderL: [30, 0, 10], elbowL: [-100, 0, 0], shoulderR: [armFwd(12, 72), 0, 4] } })
        ],
        anchorFoot: 'R',
        anchor: 'feet',
        feetAt: [-0.1, -0.35],
        props: [{ type: 'dumbbell', hand: 'L', axis: 'z' }, box([0.32, 0.4, 0.7], [-0.17, 0.2, 0.42])],
        view: 'diag'
    },
    'seated-cable-row': {
        keys: [
            P(SEATED(18, { thigh: 72, shin: -40, flatFeet: false }, { z: -0.1 }), { j: { shoulder: [armFwd(78, 18), 0, 6], elbow: [-2, 0, 0] } }),
            P(SEATED(-4, { thigh: 72, shin: -40, flatFeet: false }, { z: -0.1 }), { j: { shoulder: [36, 0, 12], elbow: [-104, 0, 0] } })
        ],
        props: [{ type: 'cable', from: [0, 0.46, 1.25], to: 'hands', towerOffset: 0.12 }, ...seat(0.46, -0.1), box([0.5, 0.35, 0.05], [0, 0.32, 0.92], [-10, 0, 0], 'frame')],
        anchor: 'none',
        view: 'side',
        camY: 0.75,
        camZ: 0.35
    },
    'straight-arm-pulldown': {
        keys: [P(stance({ T: 22, thigh: 10, shin: 8 }), { j: { shoulder: [armFwd(105, 22), 0, 10], elbow: [-10, 0, 0] } }), P(stance({ T: 22, thigh: 10, shin: 8 }), { j: { shoulder: [armFwd(-6, 22), 0, 10], elbow: [-8, 0, 0] } })],
        props: [{ type: 'cable', from: [0, 2.05, 0.95], to: 'hands', handle: 'bar', towerOffset: 0.08 }],
        view: 'side',
        camZ: 0.3
    },
    deadlift: {
        keys: [P(stance({ T: 58, thigh: 62, shin: 18, arms: 0 })), P(stance({ T: 0, thigh: 0, shin: 0, arms: 0 }))],
        props: [{ type: 'barbell' }],
        view: 'side'
    },
    'back-extension': {
        grip: 0,
        keys: [P(stance({ T: 125, thigh: -45, shin: 45 }), { j: { shoulder: [-30, 0, 20], elbow: [-130, 0, 0], neck: [-30, 0, 0] } }), P(stance({ T: 42, thigh: -45, shin: 45 }), { j: { shoulder: [-30, 0, 20], elbow: [-130, 0, 0], neck: [-10, 0, 0] } })],
        anchor: 'feet',
        feetAt: [0, -0.35],
        props: [box([0.42, 0.08, 0.3], [0, 0.6, 0.36], [-45, 0, 0]), box([0.06, 0.55, 0.06], [0, 0.28, 0.42], null, 'frame'), box([0.3, 0.06, 0.1], [0, 0.07, -0.28], null, 'frame')],
        view: 'side',
        camZ: 0.2
    },

    // ——————————————— BRAZOS ———————————————
    'barbell-curl': {
        keys: [{ j: { shoulder: [-4, 0, 10], elbow: [-6, 0, 0] } }, { j: { shoulder: [-14, 0, 10], elbow: [-138, 0, 0] } }],
        props: [{ type: 'barbell', length: 1.3, plateR: 0.16 }],
        view: 'side'
    },
    'db-curl': {
        keys: [{ j: { shoulder: [-4, 0, 8], elbow: [-6, 0, 0] } }, { j: { shoulder: [-12, 0, 8], elbow: [-138, 0, 0] } }],
        props: [{ type: 'dumbbell', hand: 'both', axis: 'x' }],
        view: 'diag'
    },
    'hammer-curl': {
        keys: [{ j: { shoulder: [-4, 0, 6], elbow: [-6, 0, 0] } }, { j: { shoulder: [-12, 0, 6], elbow: [-132, 0, 0] } }],
        props: [{ type: 'dumbbell', hand: 'both', axis: 'z' }],
        view: 'diag'
    },
    'cable-curl': {
        keys: [{ j: { shoulder: [-6, 0, 10], elbow: [-8, 0, 0] } }, { j: { shoulder: [-14, 0, 10], elbow: [-132, 0, 0] } }],
        props: [{ type: 'cable', from: [0, 0.14, 0.62], to: 'hands', handle: 'bar', towerOffset: 0.08 }],
        view: 'side',
        camZ: 0.2
    },
    'triceps-pushdown': {
        keys: [P(stance({ T: 10, thigh: 6, shin: 6 }), { j: { shoulder: [-16, 0, 8], elbow: [-104, 0, 0] } }), P(stance({ T: 10, thigh: 6, shin: 6 }), { j: { shoulder: [-12, 0, 8], elbow: [-4, 0, 0] } })],
        props: [{ type: 'cable', from: [0, 2.05, 0.42], to: 'hands', handle: 'rope', towerOffset: 0.08 }],
        view: 'side',
        camZ: 0.15
    },
    'katana-extension': {
        keys: [
            { j: { spine: [0, 18, 0], shoulderL: [-150, 0, -28], elbowL: [-128, 0, 0], shoulderR: [-4, 0, 10] } },
            { j: { spine: [0, 18, 0], shoulderL: [-150, 0, 16], elbowL: [-6, 0, 0], shoulderR: [-4, 0, 10] } }
        ],
        props: [{ type: 'cable', from: [-0.5, 0.95, -0.45], to: 'handL', towerOffset: -0.08 }],
        view: 'diag',
        camY: 1.05,
        camDist: 4.2
    },
    skullcrusher: {
        keys: [P(SUPINE_BENCH, { j: { shoulder: [-100, 0, 8], elbow: [-4, 0, 0] } }), P(SUPINE_BENCH, { j: { shoulder: [-112, 0, 8], elbow: [-118, 0, 0] } })],
        props: [{ type: 'barbell', length: 1.2, plateR: 0.15 }, ...bench(-0.25, 1.15)],
        anchor: 'none',
        ...SUPINE_CAM
    },
    'db-kickback': {
        keys: [
            P(stance({ T: 58, L: { thigh: 26, shin: 10 }, R: { thigh: 2, shin: 6 } }), { j: { shoulderL: [30, 0, 6], elbowL: [-96, 0, 0], shoulderR: [armFwd(10, 58), 0, 14] } }),
            P(stance({ T: 58, L: { thigh: 26, shin: 10 }, R: { thigh: 2, shin: 6 } }), { j: { shoulderL: [34, 0, 6], elbowL: [-2, 0, 0], shoulderR: [armFwd(10, 58), 0, 14] } })
        ],
        props: [{ type: 'dumbbell', hand: 'L', axis: 'z' }],
        view: 'side'
    },

    // ——————————————— PIERNA ———————————————
    'back-squat': {
        keys: [
            P(stance({ T: 6 }), { j: { shoulder: [30, 0, 58], elbow: [0, 0, 104] } }),
            P(stance({ T: 40, thigh: 92, shin: 34 }), { j: { shoulder: [30, 0, 58], elbow: [0, 0, 104] } })
        ],
        props: [{ type: 'barbell', at: 'back' }],
        view: 'diag'
    },
    'goblet-squat': {
        keys: [
            P(stance({ T: 4 }), { j: { shoulder: [-30, 0, 4], elbow: [-132, 0, -34] } }),
            P(stance({ T: 26, thigh: 96, shin: 36 }), { j: { shoulder: [-46, 0, 6], elbow: [-132, 0, -34] } })
        ],
        props: [{ type: 'goblet' }],
        view: 'diag'
    },
    'bulgarian-split-squat': {
        keys: [
            P(stance({ T: 8, L: { thigh: 18, shin: 4 }, R: { thigh: -34, shin: 98, ankle: [40, 0, 0] }, arms: 0 })),
            P(stance({ T: 16, L: { thigh: 86, shin: 18 }, R: { thigh: -4, shin: 112, ankle: [40, 0, 0] }, arms: 0 }))
        ],
        anchor: 'feet',
        anchorFoot: 'L',
        feetAt: [0.1, 0.3],
        props: [{ type: 'dumbbell', hand: 'both', axis: 'z' }, ...bench(-0.5, 0.5)],
        view: 'side'
    },
    lunge: {
        keys: [
            P(stance({ T: 2, L: { thigh: 22, shin: 2 }, R: { thigh: -24, shin: 18, ankle: [10, 0, 0] }, arms: 0 })),
            P(stance({ T: 6, L: { thigh: 88, shin: 8 }, R: { thigh: -8, shin: 80, ankle: [10, 0, 0] }, arms: 0 }))
        ],
        anchor: 'feet',
        anchorFoot: 'L',
        feetAt: [0.1, 0.35],
        props: [{ type: 'dumbbell', hand: 'both', axis: 'z' }],
        view: 'side'
    },
    'leg-press': {
        keys: [
            P(SEATED(-58, { thigh: 168, shin: -88, flatFeet: false }, { z: 0 }), { j: { shoulder: [-30, 0, 16], elbow: [-40, 0, 0], ankle: [-30, 0, 0] } }),
            P(SEATED(-58, { thigh: 128, shin: -124, flatFeet: false }, { z: 0 }), { j: { shoulder: [-30, 0, 16], elbow: [-40, 0, 0], ankle: [-30, 0, 0] } })
        ],
        anchor: 'none',
        props: [{ type: 'footPlate' }, ...seat(0.46, 0), box([0.42, 0.85, 0.07], [0, 0.72, -0.4], [-58, 0, 0])],
        view: 'side',
        camY: 0.85,
        camZ: 0.3,
        camDist: 4.2
    },
    'leg-extension': {
        grip: 0,
        keys: [P(SEATED(-6, {}, { seatH: 0.5 }), { j: { shoulder: [-6, 0, 18], elbow: [-30, 0, 0] } }), P(SEATED(-6, {}, { seatH: 0.5 }), { j: { shoulder: [-6, 0, 18], elbow: [-30, 0, 0], knee: [6, 0, 0], ankle: [0, 0, 0] } })],
        props: [{ type: 'anklePad', offset: [0, 0.02, 0.07] }, ...seat(0.5), backrest()],
        anchor: 'none',
        view: 'side',
        camY: 0.75,
        camZ: 0.2
    },
    rdl: {
        keys: [P(stance({ T: 0, thigh: 6, shin: 6, arms: 0 })), P(stance({ T: 74, thigh: -2, shin: 12, arms: 0 }))],
        props: [{ type: 'barbell' }],
        view: 'side'
    },
    'rdl-db': {
        keys: [P(stance({ T: 0, thigh: 6, shin: 6, arms: 0 })), P(stance({ T: 74, thigh: -2, shin: 12, arms: 0 }))],
        props: [{ type: 'dumbbell', hand: 'both', axis: 'x' }],
        view: 'side'
    },
    'leg-curl': {
        grip: 0,
        keys: [
            { root: { pos: [0, 0.6, -1.0], rot: [90, 0, 0] }, j: { shoulder: [-150, 0, 26], elbow: [-30, 0, 0], neck: [-30, 0, 0], ankle: [20, 0, 0] } },
            { root: { pos: [0, 0.6, -1.0], rot: [90, 0, 0] }, j: { shoulder: [-150, 0, 26], elbow: [-30, 0, 0], neck: [-30, 0, 0], knee: [112, 0, 0], ankle: [20, 0, 0] } }
        ],
        anchor: 'none',
        props: [{ type: 'anklePad', offset: [0, 0.0, -0.08] }, ...bench(0.05, 1.3, 0.5)],
        view: 'side',
        camY: 0.6
    },
    'hip-thrust': {
        keys: [
            { root: { rot: [-62, 0, 0] }, j: { hip: [-60, 0, 0], knee: [128, 0, 0], ankle: [-6, 0, 0], shoulder: [-26, 0, 26], elbow: [-20, 0, 0], neck: [14, 0, 0] } },
            { root: { rot: [-90, 0, 0] }, j: { hip: [-4, 0, 0], knee: [96, 0, 0], ankle: [-2, 0, 0], shoulder: [-26, 0, 26], elbow: [-20, 0, 0], neck: [24, 0, 0] } }
        ],
        anchor: 'feet',
        feetAt: [0, 0.35],
        props: [{ type: 'barbell', at: 'hips' }, box([1.0, 0.42, 0.32], [0, 0.21, -0.62])],
        view: 'side',
        camY: 0.55
    },
    'glute-bridge': {
        grip: 0,
        keys: [
            { root: { rot: [-90, 0, 0] }, j: { hip: [-58, 0, 0], knee: [112, 0, 0], ankle: [-44, 0, 0], shoulder: [0, 0, 18], neck: [10, 0, 0] } },
            { root: { rot: [-116, 0, 0] }, j: { hip: [-4, 0, 0], knee: [84, 0, 0], ankle: [-44, 0, 0], shoulder: [26, 0, 18], neck: [36, 0, 0] } }
        ],
        anchor: 'feet',
        feetAt: [0, 0.45],
        props: [{ type: 'mat', pos: [0, 0, -0.2] }],
        view: 'side',
        camY: 0.35,
        camZ: -0.2,
        camDist: 3.4
    },
    'cable-kickback': {
        grip: 0,
        keys: [
            P(stance({ T: 28, R: { thigh: 8, shin: 6 }, L: { thigh: 14, shin: 10, ankle: [10, 0, 0] } }), { j: { shoulder: [armFwd(70, 28), 0, 10], elbow: [-20, 0, 0] } }),
            P(stance({ T: 28, R: { thigh: 8, shin: 6 }, L: { thigh: -44, shin: -30, ankle: [10, 0, 0] } }), { j: { shoulder: [armFwd(70, 28), 0, 10], elbow: [-20, 0, 0] } })
        ],
        anchor: 'feet',
        anchorFoot: 'R',
        feetAt: [-0.09, -0.05],
        props: [{ type: 'cable', from: [0.09, 0.1, 0.6], to: 'ankleL', towerOffset: 0.1 }],
        view: 'side'
    },
    'calf-raise': {
        keys: [{ j: { shoulder: [-2, 0, 6] } }, { j: { shoulder: [-2, 0, 6], ankle: [34, 0, 0] } }],
        props: [{ type: 'dumbbell', hand: 'both', axis: 'z' }],
        anchor: 'ground',
        view: 'side',
        duration: 2.6
    },

    // ——————————————— CORE ———————————————
    plank: {
        grip: 0,
        keys: [
            { root: { rot: [80, 0, 0] }, j: { shoulder: [-80, 0, 6], elbow: [-92, 0, 0], neck: [-14, 0, 0], ankle: [34, 0, 0] } },
            { root: { rot: [79, 0, 0] }, j: { shoulder: [-79, 0, 6], elbow: [-93, 0, 0], neck: [-14, 0, 0], ankle: [34, 0, 0], hip: [-2, 0, 0] } }
        ],
        anchor: 'ground',
        props: [{ type: 'mat', pos: [0, 0, 0.6] }],
        view: 'side',
        camY: 0.35,
        camZ: 0.6,
        duration: 5
    },
    crunch: {
        grip: 0,
        keys: [
            { root: { pos: [0, 0.12, 0.25], rot: [-90, 0, 0] }, j: { hip: [-62, 0, 0], knee: [118, 0, 0], ankle: [-56, 0, 0], shoulder: [-150, 0, 34], elbow: [-150, 0, 0] } },
            { root: { pos: [0, 0.12, 0.25], rot: [-90, 0, 0] }, j: { hip: [-62, 0, 0], knee: [118, 0, 0], ankle: [-56, 0, 0], spine: [16, 0, 0], chest: [20, 0, 0], neck: [12, 0, 0], shoulder: [-150, 0, 34], elbow: [-150, 0, 0] } }
        ],
        anchor: 'ground',
        props: [{ type: 'mat', pos: [0, 0, -0.45] }],
        view: 'side',
        camY: 0.3,
        camZ: -0.4
    },
    'hanging-leg-raise': {
        keys: [{ j: { shoulder: [-4, 0, 172], hip: [-4, 0, 0] } }, { j: { shoulder: [-4, 0, 172], hip: [-96, 0, 0], knee: [6, 0, 0], spine: [-6, 0, 0] } }],
        anchor: 'hands',
        handsAt: [0, 2.2, 0],
        props: [{ type: 'bar', length: 1.4, pos: [0, 2.2, 0], posts: [[0.7, 2.2, 0], [-0.7, 2.2, 0]] }],
        view: 'side',
        camY: 1.35,
        camDist: 4.6
    },
    'ab-wheel': {
        keys: [
            P(stance({ T: 72, thigh: 0, shin: 90, flatFeet: false }), { j: { shoulder: [armFwd(0, 72), 0, 8], ankle: [20, 0, 0] } }),
            P(stance({ T: 84, thigh: -46, shin: 90, flatFeet: false }), { j: { shoulder: [armFwd(72, 84), 0, 8], ankle: [20, 0, 0] } })
        ],
        anchor: 'ground',
        props: [{ type: 'wheel' }, { type: 'mat', pos: [0, 0, 0.3] }],
        view: 'side',
        camY: 0.45,
        camZ: 0.3
    },
    woodchopper: {
        keys: [
            P(stance({ thigh: 8, shin: 8 }), { j: { spine: [0, -32, 0], chest: [0, -16, 0], shoulderL: [-150, -50, 10], shoulderR: [-150, -50, -10], elbow: [-8, 0, 0] } }),
            P(stance({ thigh: 18, shin: 14 }), { j: { spine: [12, 30, 0], chest: [6, 16, 0], shoulderL: [-40, 40, 10], shoulderR: [-40, 40, -10], elbow: [-8, 0, 0] } })
        ],
        props: [{ type: 'cable', from: [-0.75, 2.0, -0.1], to: 'hands', towerOffset: -0.1 }],
        view: 'front',
        camDist: 4.4
    },
    'cable-crunch': {
        keys: [
            P(stance({ T: 8, thigh: 0, shin: 90, flatFeet: false }), { j: { shoulder: [-160, 0, 30], elbow: [-150, 0, 0], ankle: [20, 0, 0] } }),
            P(stance({ T: 52, thigh: -8, shin: 90, spine: 18, chest: 14, flatFeet: false }), { j: { shoulder: [-160, 0, 30], elbow: [-150, 0, 0], ankle: [20, 0, 0] } })
        ],
        anchor: 'ground',
        props: [{ type: 'cable', from: [0, 2.05, 0.55], to: 'hands', handle: 'rope', towerOffset: 0.08 }, { type: 'mat', pos: [0, 0, 0] }],
        view: 'side',
        camY: 0.7
    }
};

export function getAnimation(key) {
    return ANIMATIONS[key] ?? null;
}
