// Generador de códigos EAN-13 en SVG para las pruebas (las imágenes se decodifican
// de verdad con zxing en el navegador).

const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
const R = L.map((p) => [...p].map((b) => (b === '0' ? '1' : '0')).join(''));
const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

/** Añade el dígito de control a 12 dígitos. */
export function withCheckDigit(twelve) {
    const d = [...twelve].map(Number);
    const sum = d.reduce((a, v, i) => a + v * (i % 2 ? 3 : 1), 0);
    return twelve + ((10 - (sum % 10)) % 10);
}

export function ean13Bits(code) {
    const d = [...code].map(Number);
    const parity = PARITY[d[0]];
    let bits = '101';
    for (let i = 1; i <= 6; i++) bits += (parity[i - 1] === 'L' ? L : G)[d[i]];
    bits += '01010';
    for (let i = 7; i <= 12; i++) bits += R[d[i]];
    return bits + '101';
}

/** SVG con el código centrado sobre fondo blanco (y algo de "envase" alrededor). */
export function ean13Svg(code, { width = 640, height = 480, module = 3 } = {}) {
    const bits = ean13Bits(code);
    const barW = bits.length * module;
    const x0 = (width - barW) / 2;
    const y0 = height / 2 - 70;
    let rects = '';
    [...bits].forEach((b, i) => {
        if (b === '1') rects += `<rect x="${x0 + i * module}" y="${y0}" width="${module}" height="140" fill="#000"/>`;
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
<rect width="100%" height="100%" fill="#e8dcc8"/>
<rect x="${x0 - 40}" y="${y0 - 30}" width="${barW + 80}" height="230" fill="#fff" rx="6"/>
${rects}
<text x="${width / 2}" y="${y0 + 175}" font-family="monospace" font-size="26" text-anchor="middle">${code}</text>
</svg>`;
}
