// Códigos de barras de productos (GTIN: EAN-8, UPC-A, EAN-13, GTIN-14).

export function cleanBarcode(raw) {
    return String(raw ?? '').replace(/\D/g, '');
}

/** Comprueba longitud y dígito de control (evita lecturas erróneas de la cámara). */
export function isValidGtin(raw) {
    const code = cleanBarcode(raw);
    if (![8, 12, 13, 14].includes(code.length)) return false;
    const digits = [...code].map(Number);
    const check = digits.pop();
    let sum = 0;
    // Desde la derecha, pesos 3,1,3,1...
    for (let i = digits.length - 1, w = 3; i >= 0; i--, w = w === 3 ? 1 : 3) sum += digits[i] * w;
    return (10 - (sum % 10)) % 10 === check;
}

/** Forma canónica para buscar y guardar: UPC-A (12) se convierte a EAN-13 con un 0 delante. */
export function canonicalBarcode(raw) {
    const code = cleanBarcode(raw);
    return code.length === 12 ? `0${code}` : code;
}

/** Variantes equivalentes de un código (para buscar en productos ya guardados). */
export function barcodeVariants(raw) {
    const c = canonicalBarcode(raw);
    const out = new Set([c, cleanBarcode(raw)]);
    if (c.length === 13 && c.startsWith('0')) out.add(c.slice(1));
    return [...out];
}
