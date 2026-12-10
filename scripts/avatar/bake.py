#!/usr/bin/env python3
"""Genera el cuerpo 3D del avatar de ejercicios a partir de MakeHuman (CC0).

Descarga la malla base, el esqueleto, los pesos y los targets de MakeHuman
(todos publicados como CC0), crea un hombre joven atlético, lo coloca en la
pose de reposo de la figura (brazos abajo, palmas hacia el cuerpo, piernas
rectas), reduce el esqueleto a las 17 articulaciones que usan las
animaciones y marca por vértice las zonas musculares, el pantalón y el pelo.

Salida:
  public/avatar/body.bin       geometría comprimida (ver lib/avatar/body-format.js)
  lib/avatar/body-meta.js      articulaciones y puntos de referencia

Uso:  python3 scripts/avatar/bake.py      (requiere numpy y conexión la primera vez)
"""

import json
import math
import os
import struct
import sys
import urllib.request

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CACHE = os.path.join(ROOT, '.cache', 'makehuman')
BASE_URL = 'https://raw.githubusercontent.com/makehumancommunity/makehuman/master/makehuman/'
SRC = {
    'base.obj': 'data/3dobjs/base.obj',
    'default.mhskel': 'data/rigs/default.mhskel',
    'default_weights.mhw': 'data/rigs/default_weights.mhw',
    'caucasian-male-young.target': 'data/targets/macrodetails/caucasian-male-young.target',
    'african-male-young.target': 'data/targets/macrodetails/african-male-young.target',
    'asian-male-young.target': 'data/targets/macrodetails/asian-male-young.target',
    'muscle-lean.target': 'data/targets/macrodetails/universal-male-young-maxmuscle-minweight.target',
    'muscle-avg.target': 'data/targets/macrodetails/universal-male-young-maxmuscle-averageweight.target',
    'proportions.target': 'data/targets/macrodetails/proportions/male-young-averagemuscle-averageweight-idealproportions.target',
}

# Mezcla de targets: varón joven (mezcla neutra de etnias) muy musculado y delgado
TARGETS = [
    ('caucasian-male-young.target', 1 / 3),
    ('african-male-young.target', 1 / 3),
    ('asian-male-young.target', 1 / 3),
    ('muscle-lean.target', 0.9),
    ('muscle-avg.target', 0.3),
    ('proportions.target', 1.0),
]

# Musculatura extra sólo en el cuerpo (la cara no cambia): (archivo, peso, ¿por lados l-/r-?)
BODY_TARGETS = [
    ('torso/torso-muscle-pectoral-incr', 1.4, False),
    ('torso/torso-muscle-dorsi-incr', 1.3, False),
    ('torso/torso-vshape-incr', 0.7, False),
    ('stomach/stomach-tone-incr', 1.5, False),
    ('armslegs/{s}-upperarm-shoulder-muscle-incr', 1.5, True),
    ('armslegs/{s}-upperarm-muscle-incr', 1.4, True),
    ('armslegs/{s}-lowerarm-muscle-incr', 1.1, True),
    ('armslegs/{s}-upperleg-muscle-incr', 1.4, True),
    ('armslegs/{s}-lowerleg-muscle-incr', 1.3, True),
    ('measure/measure-shoulder-dist-incr', 0.35, False),
    ('measure/measure-neck-circ-incr', 0.6, False),
    ('measure/measure-calf-circ-incr', 0.4, False),
]
for _t, _w, _sided in BODY_TARGETS:
    for _s in (('l', 'r') if _sided else ('',)):
        _name = _t.format(s=_s)
        SRC[_name.replace('/', '__') + '.target'] = f'data/targets/{_name}.target'

PELVIS_Y = 0.97  # altura de la pelvis de la figura (m)
ARM_REST_ABDUCTION = 7  # grados: los brazos no atraviesan la cadera en reposo

# Articulaciones de la figura → hueso de MakeHuman cuya cabeza marca el pivote
PIVOT = {
    'pelvis': 'spine05', 'spine': 'spine04', 'chest': 'spine02', 'neck': 'neck01', 'head': 'head',
    'shoulder': 'upperarm01', 'elbow': 'lowerarm01', 'wrist': 'wrist',
    'hip': 'upperleg01', 'knee': 'lowerleg01', 'ankle': 'foot',
}
PARENT = {
    'pelvis': None, 'spine': 'pelvis', 'chest': 'spine', 'neck': 'chest', 'head': 'neck',
    'shoulderL': 'chest', 'elbowL': 'shoulderL', 'wristL': 'elbowL',
    'shoulderR': 'chest', 'elbowR': 'shoulderR', 'wristR': 'elbowR',
    'hipL': 'pelvis', 'kneeL': 'hipL', 'ankleL': 'kneeL',
    'hipR': 'pelvis', 'kneeR': 'hipR', 'ankleR': 'kneeR',
}
JOINTS = list(PARENT.keys())

MUSCLES = ['chest', 'deltFront', 'deltSide', 'deltRear', 'traps', 'upperBack', 'lats', 'lowerBack', 'biceps',
           'triceps', 'forearms', 'abs', 'obliques', 'glutes', 'quads', 'hamstrings', 'adductors', 'calves']


def fetch():
    os.makedirs(CACHE, exist_ok=True)
    for name, path in SRC.items():
        dst = os.path.join(CACHE, name)
        if not os.path.exists(dst):
            print('descargando', path)
            urllib.request.urlretrieve(BASE_URL + path, dst)


def load_obj():
    verts, faces, groups, cur = [], [], {}, None
    with open(os.path.join(CACHE, 'base.obj')) as f:
        for line in f:
            if line.startswith('v '):
                verts.append([float(x) for x in line.split()[1:4]])
            elif line.startswith('g '):
                cur = line.split()[1]
            elif line.startswith('f '):
                idx = [int(t.split('/')[0]) - 1 for t in line.split()[1:]]
                groups.setdefault(cur, []).append(idx)
    return np.array(verts), groups


def apply_targets(V, targets=None, mask=None):
    V = V.copy()
    for name, w in (targets or TARGETS):
        with open(os.path.join(CACHE, name)) as f:
            for line in f:
                if line.startswith('#') or not line.strip():
                    continue
                i, x, y, z = line.split()
                k = 1.0 if mask is None else mask[int(i)]
                V[int(i)] += w * k * np.array([float(x), float(y), float(z)])
    return V


def rot_between(a, b):
    a = a / np.linalg.norm(a)
    b = b / np.linalg.norm(b)
    v = np.cross(a, b)
    c = float(np.dot(a, b))
    if np.linalg.norm(v) < 1e-9:
        return np.eye(3) if c > 0 else axis_angle(np.array([1.0, 0, 0]) if abs(a[0]) < 0.9 else np.array([0, 0, 1.0]), math.pi)
    vx = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + vx + vx @ vx * (1 / (1 + c))


def axis_angle(axis, ang):
    axis = axis / np.linalg.norm(axis)
    x, y, z = axis
    c, s, C = math.cos(ang), math.sin(ang), 1 - math.cos(ang)
    return np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s],
                     [y * x * C + z * s, c + y * y * C, y * z * C - x * s],
                     [z * x * C - y * s, z * y * C + x * s, c + z * z * C]])


class Rig:
    def __init__(self, V, sk, weights):
        self.sk = sk
        self.bones = list(sk['bones'].keys())
        J = {k: V[v].mean(0) for k, v in sk['joints'].items()}
        self.H = {b: J[d['head']] for b, d in sk['bones'].items()}
        self.T = {b: J[d['tail']] for b, d in sk['bones'].items()}
        self.parent = {b: d['parent'] for b, d in sk['bones'].items()}
        order, seen = [], set()

        def visit(b):
            if b in seen:
                return
            p = self.parent[b]
            if p:
                visit(p)
            seen.add(b)
            order.append(b)
        for b in self.bones:
            visit(b)
        self.order = order
        self.weights = weights

    def pose(self, solver):
        """FK en espacio mundo. solver(b, rig, Qparent, Pb) → rotación extra (mundo) o None."""
        Q, P = {}, {}
        for b in self.order:
            p = self.parent[b]
            if p is None:
                Qp, Pb = np.eye(3), self.H[b].copy()
            else:
                Qp = Q[p]
                Pb = P[p] + Q[p] @ (self.H[b] - self.H[p])
            A = solver(b, Qp, Pb)
            Q[b] = (A if A is not None else np.eye(3)) @ Qp
            P[b] = Pb
        return Q, P

    def skin(self, V, Q, P):
        out = np.zeros_like(V)
        tot = np.zeros(len(V))
        for b, lst in self.weights.items():
            if b not in Q or not lst:
                continue
            idx = np.array([i for i, _ in lst])
            w = np.array([w for _, w in lst])
            moved = (V[idx] - self.H[b]) @ Q[b].T + P[b]
            out[idx] += moved * w[:, None]
            tot[idx] += w
        miss = tot < 1e-6
        out[~miss] /= tot[~miss, None]
        out[miss] = V[miss]
        return out


def main():
    fetch()
    V0, groups = load_obj()
    V = apply_targets(V0)
    sk = json.load(open(os.path.join(CACHE, 'default.mhskel')))
    W = json.load(open(os.path.join(CACHE, 'default_weights.mhw')))['weights']
    # Máscara de la cara: peso de la cabeza y sus huesos faciales (la musculatura extra no la toca)
    def under_head(b):
        while b:
            if b == 'head':
                return True
            b = sk['bones'][b]['parent']
        return False
    head_w = np.zeros(len(V))
    for b, lst in W.items():
        if under_head(b):
            for i, w in lst:
                head_w[i] += w
    body_mask = 1 - np.clip(head_w * 1.6, 0, 1)
    extra = []
    for t, w, sided in BODY_TARGETS:
        for side in (('l', 'r') if sided else ('',)):
            extra.append((t.format(s=side).replace('/', '__') + '.target', w))
    V = apply_targets(V, extra, body_mask)
    rig = Rig(V, sk, W)

    def finger_tip(side):
        return rig.T[f'finger3-3.{side}']

    # ——— Pose de reposo ———
    def make_solver(fist=0.0, thumb_twist=None):
        down = np.array([0, -1.0, 0])

        def solver(b, Qp, Pb):
            if '.' not in b:
                return None
            name, side = b.split('.')
            s = 1 if side == 'L' else -1
            cur = lambda tail: Qp @ (rig.T[b] - rig.H[b]) if tail is None else Qp @ (tail - rig.H[b])
            if name == 'upperarm01':
                ab = math.radians(ARM_REST_ABDUCTION)
                tgt = np.array([math.sin(ab) * s, -math.cos(ab), 0])
                return rot_between(cur(rig.H[f'lowerarm01.{side}']), tgt)
            if name == 'upperarm02':
                return None
            if name in ('lowerarm01', 'lowerarm02'):
                # Alinear con el brazo y repartir el giro del antebrazo entre los dos huesos
                ab = math.radians(ARM_REST_ABDUCTION)
                tgt = np.array([math.sin(ab) * s, -math.cos(ab), 0])
                A = rot_between(cur(rig.T[b]), tgt) if name == 'lowerarm01' else rot_between(cur(rig.T[b]), tgt)
                if thumb_twist is not None:
                    A = axis_angle(tgt, thumb_twist[side] / 2) @ A
                return A
            if name == 'wrist':
                ab = math.radians(ARM_REST_ABDUCTION)
                tgt = np.array([math.sin(ab) * s, -math.cos(ab), 0])
                return rot_between(cur(rig.H[f'finger3-1.{side}']), tgt)
            if name == 'upperleg01':
                return rot_between(cur(rig.H[f'lowerleg01.{side}']), down)
            if name == 'lowerleg01':
                return rot_between(cur(rig.H[f'foot.{side}']), down)
            if name == 'foot':
                d = cur(rig.T[b])
                h = np.array([d[0], 0, d[2]])
                return rot_between(h, np.array([0, 0, 1.0]))
            if fist and name.startswith('finger') and not name.startswith('finger1'):
                k = int(name.split('-')[1])
                ang = [0, 0.95, 1.35, 0.95][k] * fist
                # Eje de flexión: perpendicular al dedo y a la palma (la palma mira hacia el cuerpo)
                d = cur(None)
                axis = np.cross(d, np.array([-s, 0, 0]))
                return axis_angle(axis, ang)
            if fist and name.startswith('finger1'):
                k = int(name.split('-')[1])
                d = cur(None)
                axis = np.cross(d, np.array([-s, 0, 0]))
                return axis_angle(axis, [0, 0.25, 0.5, 0.6][k] * fist)
            return None
        return solver

    # Primera pasada: medir hacia dónde apunta el pulgar y calcular el giro del antebrazo
    Q, P = rig.pose(make_solver())
    twist = {}
    for side, s in (('L', 1), ('R', -1)):
        thumb = P[f'finger1-2.{side}'] - P[f'wrist.{side}']
        ab = math.radians(ARM_REST_ABDUCTION)
        axis = np.array([math.sin(ab) * s, -math.cos(ab), 0])
        t = thumb - axis * np.dot(thumb, axis)
        want = np.array([0, 0, 1.0])
        want = want - axis * np.dot(want, axis)
        ang = math.atan2(np.dot(np.cross(t, want), axis), np.dot(t, want))
        twist[side] = ang
    solver = make_solver(thumb_twist=twist)
    Q, P = rig.pose(solver)
    Vr = rig.skin(V, Q, P)
    Qf, Pf = rig.pose(make_solver(fist=1.0, thumb_twist=twist))
    Vf = rig.skin(V, Qf, Pf)

    # ——— Escala y origen: pelvis en (0, PELVIS_Y, 0) ———
    body_idx = sorted({i for f in groups['body'] for i in f})
    floor = Vr[body_idx, 1].min()
    pelvis = P['spine05']
    scale = PELVIS_Y / (pelvis[1] - floor)
    offset = np.array([-pelvis[0], -floor, -pelvis[2]])

    def tr(p):
        return (p + offset) * scale

    Vr = tr(Vr)
    Vf = tr(Vf)
    Pm = {b: tr(p) for b, p in P.items()}

    # Posiciones absolutas de las articulaciones de la figura
    absj = {}
    for j in JOINTS:
        base, side = (j[:-1], j[-1]) if j[-1] in 'LR' and j not in ('neck', 'head') else (j, None)
        mh = PIVOT[base] + (f'.{side}' if side else '')
        absj[j] = Pm[mh]
    absj['pelvis'] = np.array([0, PELVIS_Y, 0])
    for j in ('spine', 'chest', 'neck', 'head'):
        absj[j][0] = 0

    # ——— Pesos reducidos ———
    def target_joint(b):
        name, side = (b.split('.') + [None])[:2]
        sfx = side or ''
        if name in ('root', 'spine05') or name.startswith('pelvis'):
            return [('pelvis', 1)]
        if name in ('spine04', 'spine03'):
            return [('spine', 1)]
        if name in ('spine02', 'spine01') or name.startswith(('clavicle', 'breast', 'pectoral')):
            return [('chest', 1)]
        if name == 'shoulder01':
            return [('chest', 0.55), (f'shoulder{sfx}', 0.45)]
        if name.startswith('neck'):
            return [('neck', 1)]
        if name.startswith('upperarm'):
            return [(f'shoulder{sfx}', 1)]
        if name.startswith('lowerarm'):
            return [(f'elbow{sfx}', 1)]
        if name.startswith(('wrist', 'metacarpal', 'finger')):
            return [(f'wrist{sfx}', 1)]
        if name.startswith('upperleg'):
            return [(f'hip{sfx}', 1)]
        if name.startswith('lowerleg'):
            return [(f'knee{sfx}', 1)]
        if name.startswith(('foot', 'toe')):
            return [(f'ankle{sfx}', 1)]
        return [('head', 1)]

    n = len(V)
    best = np.zeros(n)
    mh_dom = [''] * n
    for b, lst in W.items():
        for i, w in lst:
            if w > best[i]:
                best[i] = w
                mh_dom[i] = b
    acc = np.zeros((n, len(JOINTS)))
    jindex = {j: i for i, j in enumerate(JOINTS)}
    for b, lst in W.items():
        for tj, f in target_joint(b):
            k = jindex[tj]
            for i, w in lst:
                acc[i, k] += w * f

    # ——— Sólo la malla del cuerpo ———
    remap = -np.ones(n, dtype=int)
    remap[body_idx] = np.arange(len(body_idx))
    tris = []
    for f in groups['body']:
        for k in range(1, len(f) - 1):
            tris.append([remap[f[0]], remap[f[k]], remap[f[k + 1]]])
    tris = np.array(tris, dtype=np.int64)
    pos = Vr[body_idx]
    fist_delta = Vf[body_idx] - pos
    acc = acc[body_idx]

    skin_i = np.argsort(-acc, axis=1)[:, :4]
    skin_w = np.take_along_axis(acc, skin_i, axis=1)
    skin_w = skin_w / np.maximum(skin_w.sum(1, keepdims=True), 1e-9)
    dominant = skin_i[:, 0]

    # ——— Ojos (centro y radio, en coordenadas de la figura) ———
    eyes = {}
    for side, g in (('L', 'helper-l-eye'), ('R', 'helper-r-eye')):
        idx = sorted({i for f in groups[g] for i in f})
        pts = tr(rig.skin(V, Q, P)[idx])
        c = pts.mean(0)
        eyes[side] = (c, float(np.linalg.norm(pts - c, axis=1).mean()))

    pos = load_regions().sculpt(pos, tris, dominant, JOINTS)
    paint, muscle_slots = paint_regions(pos, dominant, absj, jindex, tris)

    # Punto de agarre (en coordenadas locales de la muñeca, que en reposo no está girada)
    extra = {'handGrip': {}, 'foot': {}}
    for side, s in (('L', 1), ('R', -1)):
        w = absj[f'wrist{side}']
        # Centro del puño: centroide de las falanges ya flexionadas, un poco hacia la palma
        fing = [i for i in range(len(body_idx)) if mh_dom[body_idx[i]].startswith(('finger2', 'finger3', 'finger4', 'finger5')) and mh_dom[body_idx[i]].endswith(side)]
        g = (pos[fing] + fist_delta[fing]).mean(0) + np.array([s * 0.004, 0.006, 0])
        extra['handGrip'][side] = g - w
        # Talón y punta del pie, en coordenadas locales del tobillo
        a = absj[f'ankle{side}']
        fv = pos[dominant == jindex[f'ankle{side}']]
        extra['foot'][side] = {'heel': np.array([0, fv[:, 1].min() - a[1], fv[:, 2].min() + 0.03 - a[2]]),
                               'toe': np.array([0, fv[:, 1].min() - a[1], fv[:, 2].max() - 0.04 - a[2]])}

    write_outputs(pos, tris, fist_delta, skin_i, skin_w, muscle_slots, paint, absj, eyes, extra)


# ——— Regiones: músculos, pantalón y pelo ———
def load_regions():
    import importlib.util
    spec = importlib.util.spec_from_file_location('regions', os.path.join(os.path.dirname(__file__), 'regions.py'))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def paint_regions(pos, dominant, J, jindex, tris):
    return load_regions().paint(pos, dominant, J, jindex, MUSCLES, JOINTS, tris)


def write_outputs(pos, tris, fist_delta, skin_i, skin_w, muscle_slots, paint, absj, eyes, extra):
    n = len(pos)
    lo, hi = pos.min(0), pos.max(0)
    q = np.round((pos - lo) / (hi - lo) * 65535 - 32768).astype('<i2')
    hand = np.where(np.linalg.norm(fist_delta, axis=1) > 1e-5)[0]
    fd = np.round(fist_delta[hand] / 1e-4).astype('<i2')
    sw = np.round(skin_w * 255).astype(np.int32)
    sw[:, 0] += 255 - sw.sum(1)  # que sumen exactamente 255
    parts = [
        struct.pack('<4sIII', b'AVB1', n, len(tris), len(hand)),
        struct.pack('<6f', *lo, *hi),
        q.tobytes(),
        tris.astype('<u2').tobytes(),
        skin_i.astype('u1').tobytes(),
        sw.astype('u1').tobytes(),
        muscle_slots.astype('u1').tobytes(),
        paint.astype('u1').tobytes(),
        hand.astype('<u2').tobytes(),
        fd.tobytes(),
    ]
    os.makedirs(os.path.join(ROOT, 'public', 'avatar'), exist_ok=True)
    out = os.path.join(ROOT, 'public', 'avatar', 'body.bin')
    with open(out, 'wb') as f:
        for p in parts:
            f.write(p)
            f.write(b'\0' * ((-len(p)) % 4))  # alineación a 4 bytes
    print('body.bin', os.path.getsize(out), 'bytes;', n, 'vértices;', len(tris), 'triángulos')

    r = lambda v: [round(float(x), 4) for x in v]
    meta = {
        'joints': JOINTS,
        'parent': PARENT,
        'rest': {j: r(p) for j, p in absj.items()},
        'muscles': MUSCLES,
        'eyes': {s: {'center': r(c), 'radius': round(rad, 4)} for s, (c, rad) in eyes.items()},
        'handGrip': {s: r(v) for s, v in extra['handGrip'].items()},
        'foot': {s: {k: r(v) for k, v in d.items()} for s, d in extra['foot'].items()},
    }
    js = ('// Generado por scripts/avatar/bake.py a partir de MakeHuman (CC0). No editar a mano.\n'
          'export const BODY_META = ' + json.dumps(meta, indent=4) + ';\n')
    with open(os.path.join(ROOT, 'lib', 'avatar', 'body-meta.js'), 'w') as f:
        f.write(js)


if __name__ == '__main__':
    sys.exit(main())
