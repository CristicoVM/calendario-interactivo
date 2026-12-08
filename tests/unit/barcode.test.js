import { beforeEach, describe, expect, it } from 'vitest';
import { barcodeVariants, canonicalBarcode, isValidGtin } from '../../lib/barcode.js';
import { normalizeOffProduct } from '../../lib/off.js';
import { clearOffCache, lookupBarcode } from '../../lib/server/off.js';
import { initialState, saveCustomFood, foodByBarcode } from '../../lib/state.js';

describe('códigos de barras', () => {
    it('valida el dígito de control de EAN-13, EAN-8 y UPC-A', () => {
        expect(isValidGtin('3017624010701')).toBe(true); // EAN-13
        expect(isValidGtin('3017624010702')).toBe(false);
        expect(isValidGtin('96385074')).toBe(true); // EAN-8
        expect(isValidGtin('036000291452')).toBe(true); // UPC-A
        expect(isValidGtin('12345')).toBe(false);
        expect(isValidGtin('')).toBe(false);
    });

    it('normaliza UPC-A a EAN-13 y genera variantes equivalentes', () => {
        expect(canonicalBarcode('036000291452')).toBe('0036000291452');
        expect(barcodeVariants('0036000291452')).toContain('036000291452');
        expect(canonicalBarcode(' 3017-6240-10701 ')).toBe('3017624010701');
    });
});

const offProduct = (over = {}, nutr = {}) => ({
    status: 1,
    product: {
        code: '8410000000001',
        product_name_es: 'Yogur natural',
        brands: 'Marca Ejemplo,Otra',
        serving_quantity: 125,
        serving_quantity_unit: 'g',
        nutriments: {
            'energy-kcal_100g': 61,
            proteins_100g: 3.5,
            carbohydrates_100g: 4.7,
            fat_100g: 3.2,
            fiber_100g: 0,
            ...nutr
        },
        ...over
    }
});

describe('normalización de Open Food Facts', () => {
    it('convierte un producto completo', () => {
        const r = normalizeOffProduct(offProduct(), '8410000000001');
        expect(r.found).toBe(true);
        expect(r.complete).toBe(true);
        expect(r.food).toMatchObject({
            name: 'Yogur natural (Marca Ejemplo)',
            brand: 'Marca Ejemplo',
            barcode: '8410000000001',
            per100: { kcal: 61, protein: 3.5, carbs: 4.7, fat: 3.2, fiber: 0 },
            serving: { name: 'porción', grams: 125 }
        });
        expect(r.warnings).toEqual([]);
    });

    it('usa kJ cuando faltan las kcal y calcula desde los macros si no hay energía', () => {
        const kj = normalizeOffProduct(offProduct({}, { 'energy-kcal_100g': undefined, 'energy-kj_100g': 255 }), 'x');
        expect(kj.food.per100.kcal).toBe(61);
        const none = normalizeOffProduct(offProduct({}, { 'energy-kcal_100g': undefined }), 'x');
        expect(none.complete).toBe(true);
        expect(none.food.per100.kcal).toBe(Math.round(3.5 * 4 + 4.7 * 4 + 3.2 * 9));
        expect(none.warnings.join(' ')).toMatch(/calculado/);
    });

    it('convierte valores por porción a valores por 100 g', () => {
        const r = normalizeOffProduct(
            offProduct({ serving_quantity: 30 }, { 'energy-kcal_100g': undefined, proteins_100g: undefined, carbohydrates_100g: undefined, fat_100g: undefined, 'energy-kcal_serving': 120, proteins_serving: 3, carbohydrates_serving: 21, fat_serving: 2.4 }),
            'x'
        );
        expect(r.food.per100).toMatchObject({ kcal: 400, protein: 10, carbs: 70, fat: 8 });
    });

    it('marca como incompleto un producto sin macros y como no encontrado si status es 0', () => {
        const r = normalizeOffProduct(offProduct({}, { proteins_100g: undefined, fat_100g: undefined }), 'x');
        expect(r.complete).toBe(false);
        expect(r.missing).toEqual(['protein', 'fat']);
        expect(normalizeOffProduct({ status: 0 }, 'x').found).toBe(false);
    });

    it('avisa de calorías incoherentes, productos líquidos y nombres ausentes', () => {
        const r = normalizeOffProduct(offProduct({ product_name_es: '', product_name: '', serving_size: '250 ml', serving_quantity: undefined }, { 'energy-kcal_100g': 300 }), '8410000000001');
        expect(r.food.name).toBe('Producto 8410000000001');
        const text = r.warnings.join(' ');
        expect(text).toMatch(/no cuadran/);
        expect(text).toMatch(/líquido/);
        expect(text).toMatch(/sin nombre|no tiene nombre/);
        expect(r.food.serving.grams).toBe(250);
    });

    it('acepta fibra mayor que los hidratos (etiqueta europea)', () => {
        const r = normalizeOffProduct(offProduct({}, { 'energy-kcal_100g': 486, proteins_100g: 17, carbohydrates_100g: 8, fat_100g: 31, fiber_100g: 34 }), 'x');
        expect(r.food.per100.fiber).toBe(34);
        expect(r.warnings.join(' ')).not.toMatch(/no cuadran/);
    });
});

describe('consulta en el servidor', () => {
    beforeEach(() => clearOffCache());

    it('consulta Open Food Facts, normaliza y cachea', async () => {
        let calls = 0;
        const fetchImpl = async (url, opts) => {
            calls++;
            expect(url).toContain('/api/v2/product/3017624010701.json');
            expect(opts.headers['User-Agent']).toMatch(/NutriFit/);
            return new Response(JSON.stringify(offProduct()), { status: 200 });
        };
        const r = await lookupBarcode('3017624010701', { fetchImpl });
        expect(r.complete).toBe(true);
        await lookupBarcode('3017624010701', { fetchImpl });
        expect(calls).toBe(1);
    });

    it('distingue no encontrado, error de red y código no válido', async () => {
        const notFound = await lookupBarcode('96385074', { fetchImpl: async () => new Response('{}', { status: 404 }) });
        expect(notFound.found).toBe(false);
        await expect(lookupBarcode('036000291452', { fetchImpl: async () => Promise.reject(new Error('offline')) })).rejects.toMatchObject({ status: 502 });
        await expect(lookupBarcode('123', { fetchImpl: async () => new Response('{}') })).rejects.toMatchObject({ status: 400 });
    });
});

describe('productos escaneados guardados', () => {
    it('se guardan con su código y se encuentran por él', () => {
        const s = saveCustomFood(initialState(), {
            name: 'Yogur natural',
            brand: 'Marca',
            barcode: '8410000000001',
            per100: { kcal: 61, protein: 3.5, carbs: 4.7, fat: 3.2, fiber: 0 },
            serving: { name: 'porción', grams: 125 }
        });
        const f = foodByBarcode(s, '8410000000001');
        expect(f).toMatchObject({ id: 'barcode-8410000000001', category: 'Escaneados', brand: 'Marca' });
        expect(f.aliases).toContain('8410000000001');
    });
});
