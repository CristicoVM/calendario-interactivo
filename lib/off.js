// Normaliza un producto de Open Food Facts (https://world.openfoodfacts.org) al
// formato de alimento de la aplicación (valores por 100 g).

import { atwaterKcal, checkEnergyConsistency } from './nutrition.js';

export const OFF_FIELDS = [
    'code',
    'product_name',
    'product_name_es',
    'generic_name_es',
    'brands',
    'quantity',
    'serving_size',
    'serving_quantity',
    'serving_quantity_unit',
    'nutriments',
    'nutrition_data_per',
    'image_front_small_url'
];

const num = (v) => {
    if (v === '' || v == null) return null;
    const n = typeof v === 'string' ? Number(v.replace(',', '.')) : Number(v);
    return Number.isFinite(n) && n >= 0 ? n : null;
};
const round1 = (v) => Math.round(v * 10) / 10;

function per100From(nutr, servingGrams) {
    const get = (key) => {
        const direct = num(nutr[`${key}_100g`]);
        if (direct != null) return direct;
        const perServing = num(nutr[`${key}_serving`]);
        if (perServing != null && servingGrams > 0) return (perServing * 100) / servingGrams;
        return null;
    };
    let kcal = get('energy-kcal');
    if (kcal == null) {
        const kj = get('energy-kj') ?? (nutr.energy_unit === 'kcal' ? null : get('energy'));
        if (kj != null) kcal = kj / 4.184;
    }
    return { kcal, protein: get('proteins'), carbs: get('carbohydrates'), fat: get('fat'), fiber: get('fiber') };
}

function servingGramsOf(p) {
    const q = num(p.serving_quantity);
    const unit = String(p.serving_quantity_unit ?? '').toLowerCase();
    if (q && q > 0 && q <= 2000 && (!unit || unit === 'g' || unit === 'ml')) return q;
    const m = String(p.serving_size ?? '').match(/(\d+(?:[.,]\d+)?)\s*(g|ml)\b/i);
    if (m) {
        const v = num(m[1]);
        if (v && v > 0 && v <= 2000) return v;
    }
    return null;
}

/**
 * @returns {{ found: boolean, complete: boolean, food?: object, missing: string[], warnings: string[] }}
 */
export function normalizeOffProduct(json, code) {
    const p = json?.product;
    if (!p || json.status === 0 || json.status === 'failure') return { found: false, complete: false, missing: [], warnings: [] };

    const warnings = [];
    const servingGrams = servingGramsOf(p);
    const raw = per100From(p.nutriments ?? {}, servingGrams);
    const missing = ['protein', 'carbs', 'fat'].filter((k) => raw[k] == null);

    if (raw.kcal == null && !missing.length) {
        raw.kcal = atwaterKcal(raw);
        warnings.push('El producto no indica las calorías: se han calculado a partir de los macronutrientes.');
    }
    if (raw.kcal == null) missing.unshift('kcal');
    if (raw.fiber == null && !missing.length) warnings.push('El producto no indica la fibra; se ha contado como 0 g.');

    const brand = String(p.brands ?? '').split(',')[0].trim();
    const baseName = (p.product_name_es || p.product_name || p.generic_name_es || '').trim();
    const name = (baseName ? (brand && !baseName.toLowerCase().includes(brand.toLowerCase()) ? `${baseName} (${brand})` : baseName) : `Producto ${code}`).slice(0, 80);
    if (!baseName) warnings.push('El producto no tiene nombre en la base de datos; puedes cambiarlo.');

    const per100 = {
        kcal: raw.kcal != null ? Math.round(raw.kcal) : 0,
        protein: raw.protein != null ? round1(raw.protein) : 0,
        carbs: raw.carbs != null ? round1(raw.carbs) : 0,
        fat: raw.fat != null ? round1(raw.fat) : 0,
        fiber: raw.fiber != null ? round1(raw.fiber) : 0
    };

    if (!missing.length) {
        if (per100.protein + per100.carbs + per100.fat > 101) warnings.push('Los macronutrientes suman más de 100 g por 100 g: revisa los valores.');
        const c = checkEnergyConsistency(per100);
        if (!c.ok) warnings.push(`Las calorías declaradas (${per100.kcal} kcal) no cuadran con los macronutrientes (≈ ${Math.round(c.expected)} kcal). Puede ser un error del producto en la base de datos.`);
    }

    const isLiquid = /ml\b/i.test(`${p.serving_size ?? ''} ${p.quantity ?? ''}`) || String(p.serving_quantity_unit).toLowerCase() === 'ml';
    if (isLiquid) warnings.push('Producto líquido: se cuenta 1 ml ≈ 1 g.');

    return {
        found: true,
        complete: missing.length === 0,
        missing,
        warnings,
        food: {
            name,
            brand: brand || null,
            barcode: code,
            per100,
            serving: servingGrams ? { name: 'porción', grams: round1(servingGrams) } : { name: '100 g', grams: 100 },
            imageUrl: typeof p.image_front_small_url === 'string' && p.image_front_small_url.startsWith('https://') ? p.image_front_small_url : null,
            source: 'openfoodfacts'
        }
    };
}
