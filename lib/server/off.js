// Consulta de productos en Open Food Facts desde el servidor (sin clave de API).
// Se hace en el servidor para poder cachear resultados y no depender de CORS.

import { canonicalBarcode, isValidGtin } from '../barcode.js';
import { normalizeOffProduct, OFF_FIELDS } from '../off.js';
import { HttpError } from './http.js';

const BASE = () => (process.env.OFF_BASE_URL || 'https://world.openfoodfacts.org').replace(/\/$/, '');
const TIMEOUT_MS = 8000;
const cache = new Map();
const CACHE_MS = 12 * 3600 * 1000;
const NOT_FOUND_CACHE_MS = 30 * 60 * 1000;
const MAX_CACHE = 500;

export function clearOffCache() {
    cache.clear();
}

export async function lookupBarcode(rawCode, { fetchImpl = fetch } = {}) {
    if (!isValidGtin(rawCode)) throw new HttpError('El código de barras no es válido (revisa los dígitos).', 400);
    const code = canonicalBarcode(rawCode);
    const hit = cache.get(code);
    if (hit && Date.now() - hit.at < (hit.value.found ? CACHE_MS : NOT_FOUND_CACHE_MS)) return hit.value;

    const url = `${BASE()}/api/v2/product/${code}.json?fields=${OFF_FIELDS.join(',')}&lc=es`;
    let res;
    try {
        res = await fetchImpl(url, {
            headers: { 'User-Agent': 'NutriFit/1.0 (aplicacion de nutricion)', Accept: 'application/json' },
            signal: AbortSignal.timeout(TIMEOUT_MS)
        });
    } catch {
        throw new HttpError('No se pudo consultar la base de datos de productos. Comprueba la conexión e inténtalo de nuevo.', 502);
    }
    let value;
    if (res.status === 404) {
        value = { found: false, complete: false, missing: [], warnings: [] };
    } else if (!res.ok) {
        throw new HttpError('La base de datos de productos no está disponible ahora mismo. Inténtalo más tarde.', 502);
    } else {
        let json;
        try {
            json = await res.json();
        } catch {
            throw new HttpError('Respuesta no válida de la base de datos de productos.', 502);
        }
        value = normalizeOffProduct(json, code);
    }
    if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
    cache.set(code, { at: Date.now(), value });
    return value;
}
