// Decodifica public/avatar/body.bin (generado por scripts/avatar/bake.py).
// Formato (little endian, cada bloque alineado a 4 bytes):
//   'AVB1' u32 vértices u32 triángulos u32 vérticesMano
//   f32×6 caja (min, max) para descuantizar posiciones
//   i16×3n posiciones · u16×3t índices · u8×4n huesos · u8×4n pesos
//   u8×4n músculos (idA, pesoA, idB, pesoB) · u8×3n pintura (pantalón, pelo, sombreado de pliegues)
//   u16×m vértices de la mano · i16×3m desplazamiento del puño (×1e-4 m)

export function parseBody(buffer) {
    const dv = new DataView(buffer);
    const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
    if (magic !== 'AVB1') throw new Error('Formato de avatar no reconocido');
    const n = dv.getUint32(4, true);
    const t = dv.getUint32(8, true);
    const m = dv.getUint32(12, true);
    const lo = [dv.getFloat32(16, true), dv.getFloat32(20, true), dv.getFloat32(24, true)];
    const hi = [dv.getFloat32(28, true), dv.getFloat32(32, true), dv.getFloat32(36, true)];
    let off = 40;
    const take = (Type, count) => {
        const arr = new Type(buffer.slice(off, off + count * Type.BYTES_PER_ELEMENT));
        off += count * Type.BYTES_PER_ELEMENT;
        off += (4 - (off % 4)) % 4;
        return arr;
    };
    const q = take(Int16Array, n * 3);
    const index = take(Uint16Array, t * 3);
    const skinIndex = take(Uint8Array, n * 4);
    const skinW = take(Uint8Array, n * 4);
    const muscle = take(Uint8Array, n * 4);
    const paint = take(Uint8Array, n * 3);
    const hand = take(Uint16Array, m);
    const fd = take(Int16Array, m * 3);

    const position = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) {
        const k = i % 3;
        position[i] = lo[k] + ((q[i] + 32768) / 65535) * (hi[k] - lo[k]);
    }
    const skinWeight = new Float32Array(n * 4);
    for (let i = 0; i < n * 4; i++) skinWeight[i] = skinW[i] / 255;
    const fist = new Float32Array(n * 3);
    for (let i = 0; i < m; i++) for (let k = 0; k < 3; k++) fist[hand[i] * 3 + k] = fd[i * 3 + k] * 1e-4;
    return { count: n, position, index, skinIndex, skinWeight, muscle, paint, fist };
}
