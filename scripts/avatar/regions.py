"""Zonas pintadas sobre el cuerpo del avatar (las usa bake.py).

Coordenadas en metros en la pose de reposo: Y arriba, la figura mira a +Z,
lado izquierdo en +X. Cada músculo se define con elipsoides (lado izquierdo;
el derecho se refleja) y sólo afecta a vértices cuyo hueso dominante está en
la lista indicada, para que no se "salga" a zonas vecinas.
"""

import numpy as np

# músculo: [(huesos permitidos, centro, radios), ...]
MUSCLE_SHAPES = {
    'chest': [(('chest', 'shoulder'), (0.085, 1.325, 0.085), (0.1, 0.075, 0.075))],
    'deltFront': [(('shoulder', 'chest'), (0.265, 1.375, 0.075), (0.058, 0.09, 0.05))],
    'deltSide': [(('shoulder', 'chest'), (0.31, 1.375, 0.01), (0.05, 0.095, 0.06))],
    'deltRear': [(('shoulder', 'chest'), (0.265, 1.375, -0.065), (0.058, 0.09, 0.05))],
    'traps': [(('chest', 'neck'), (0.075, 1.475, -0.035), (0.11, 0.075, 0.085)),
              (('chest',), (0.0, 1.35, -0.1), (0.09, 0.1, 0.05))],
    'upperBack': [(('chest',), (0.075, 1.3, -0.1), (0.075, 0.085, 0.06))],
    'lats': [(('chest', 'spine'), (0.15, 1.2, -0.08), (0.08, 0.15, 0.09))],
    'lowerBack': [(('spine', 'pelvis', 'chest'), (0.04, 1.06, -0.1), (0.05, 0.12, 0.06))],
    'abs': [(('spine', 'chest', 'pelvis'), (0.0, 1.1, 0.1), (0.075, 0.165, 0.07))],
    'obliques': [(('spine', 'chest', 'pelvis'), (0.135, 1.06, 0.03), (0.055, 0.11, 0.09))],
    'glutes': [(('pelvis', 'hip'), (0.09, 0.9, -0.1), (0.11, 0.1, 0.09))],
    'biceps': [(('shoulder',), (0.272, 1.27, 0.048), (0.05, 0.11, 0.05))],
    'triceps': [(('shoulder',), (0.278, 1.28, -0.048), (0.056, 0.13, 0.052))],
    'forearms': [(('elbow',), (0.3, 1.04, 0.0), (0.062, 0.12, 0.062))],
    'quads': [(('hip',), (0.12, 0.72, 0.065), (0.095, 0.22, 0.08))],
    'hamstrings': [(('hip',), (0.115, 0.7, -0.075), (0.09, 0.21, 0.07))],
    'adductors': [(('hip',), (0.055, 0.8, 0.0), (0.055, 0.13, 0.075))],
    'calves': [(('knee',), (0.107, 0.4, -0.1), (0.07, 0.14, 0.07))],
}


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def bone_names(names, side):
    out = []
    for b in names:
        out.append(b + side if b in ('shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle') else b)
    return out


def paint(pos, dominant, J, jindex, MUSCLES, JOINTS, tris=None):
    n = len(pos)
    dom_name = np.array(JOINTS)[dominant]
    weights = np.zeros((n, len(MUSCLES)))
    for mi, m in enumerate(MUSCLES):
        for bones, c, r in MUSCLE_SHAPES.get(m, []):
            for side, s in (('L', 1), ('R', -1)):
                allowed = np.isin(dom_name, bone_names(bones, side))
                cc = np.array([c[0] * s, c[1], c[2]])
                d = np.linalg.norm((pos - cc) / np.array(r), axis=1)
                w = 1 - smoothstep(0.72, 1.0, d)
                weights[:, mi] = np.maximum(weights[:, mi], w * allowed)
    order = np.argsort(-weights, axis=1)[:, :2]
    wv = np.take_along_axis(weights, order, axis=1)
    slots = np.zeros((n, 4), dtype=np.uint8)
    slots[:, 0] = order[:, 0]
    slots[:, 1] = np.round(wv[:, 0] * 255)
    slots[:, 2] = order[:, 1]
    slots[:, 3] = np.round(wv[:, 1] * 255)

    y, z = pos[:, 1], pos[:, 2]
    # Pantalón corto: de la cintura a medio muslo
    lower = np.isin(dom_name, ['pelvis', 'spine', 'hipL', 'hipR'])
    shorts = smoothstep(0.69, 0.71, y) * (1 - smoothstep(0.995, 1.01, y)) * lower
    # Pelo corto: línea del pelo inclinada (frente alta, nuca baja), sin cubrir las orejas
    x = np.abs(pos[:, 0])
    scalp = np.isin(dom_name, ['head', 'neck']) & ((dom_name == 'head') | (z < 0.0))
    hair_line = 1.735 - (0.12 - z) * 0.7
    hair = smoothstep(hair_line - 0.006, hair_line + 0.006, y) * scalp
    hair *= 1 - smoothstep(0.072, 0.08, x) * (1 - smoothstep(1.7, 1.715, y))

    paint = np.zeros((n, 3), dtype=np.uint8)
    paint[:, 0] = np.round(shorts * 255)
    paint[:, 1] = np.round(hair * 255)
    paint[:, 2] = np.round(crease_shade(pos, tris) * 255) if tris is not None else 255
    return paint, slots


def crease_shade(pos, tris):
    """Oscurece pliegues y surcos entre músculos (aproximación de oclusión por curvatura)."""
    n = len(pos)
    # Normales por vértice
    a, b, c = pos[tris[:, 0]], pos[tris[:, 1]], pos[tris[:, 2]]
    fn = np.cross(b - a, c - a)
    normals = np.zeros_like(pos)
    for k in range(3):
        np.add.at(normals, tris[:, k], fn)
    normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-12)
    # Vecinos
    edges = np.concatenate([tris[:, [0, 1]], tris[:, [1, 2]], tris[:, [2, 0]]])
    edges = np.concatenate([edges, edges[:, ::-1]])
    edges = np.unique(edges, axis=0)
    cnt = np.bincount(edges[:, 0], minlength=n).astype(float)

    def neighbour_mean(v):
        acc = np.zeros((n,) + v.shape[1:])
        np.add.at(acc, edges[:, 0], v[edges[:, 1]])
        return acc / np.maximum(cnt, 1).reshape((-1,) + (1,) * (v.ndim - 1))

    # Curvatura a varias escalas (suavizando la posición) para captar surcos anchos
    shade = np.zeros(n)
    smooth = pos.copy()
    for it in range(1, 25):
        smooth = neighbour_mean(smooth)
        if it in (2, 6, 12, 24):
            lap = smooth - pos
            shade += np.einsum('ij,ij->i', lap, normals)  # >0 cóncavo
    # Normalizar por escala típica
    shade = shade / 0.009
    shade = np.clip(shade, 0, 1)
    for _ in range(2):
        shade = neighbour_mean(shade[:, None])[:, 0]
    return 1 - 0.6 * np.clip(shade, 0, 1)


def vertex_normals(pos, tris):
    a, b, c = pos[tris[:, 0]], pos[tris[:, 1]], pos[tris[:, 2]]
    fn = np.cross(b - a, c - a)
    normals = np.zeros_like(pos)
    for k in range(3):
        np.add.at(normals, tris[:, k], fn)
    return normals / np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-12)


def sculpt(pos, tris, dominant, JOINTS):
    """Marca los abdominales (línea alba, tres intersecciones y los bordes laterales)."""
    dom_name = np.array(JOINTS)[dominant]
    n = vertex_normals(pos, tris)
    x, y, z = np.abs(pos[:, 0]), pos[:, 1], pos[:, 2]
    torso = np.isin(dom_name, ['spine', 'chest', 'pelvis']) & (z > 0.04) & (n[:, 2] > 0.3)
    band = smoothstep(0.985, 1.005, y) * (1 - smoothstep(1.2, 1.225, y))
    groove = lambda d, w: np.exp(-(d / w) ** 2)
    # Línea alba (centro)
    depth = 0.007 * groove(x, 0.009) * band
    # Intersecciones tendinosas: tres líneas horizontales algo arqueadas
    inside = 1 - smoothstep(0.058, 0.07, x)
    for yi in (1.062, 1.118, 1.17):
        depth += 0.006 * groove(y - (yi + 0.12 * x * x), 0.008) * inside * smoothstep(0.004, 0.012, x)
    # Bordes laterales (línea semilunar)
    edge = groove(x - (0.074 + 0.25 * (1.2 - y) * (1.2 - y)), 0.01)
    depth += 0.006 * edge * band
    # Ligero abombamiento de cada bloque
    bulge = 0.0025 * inside * band * (1 - groove(x, 0.01))
    disp = (bulge - depth) * torso
    return pos + n * disp[:, None]
