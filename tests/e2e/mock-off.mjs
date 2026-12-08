// Servidor falso de Open Food Facts para las pruebas end-to-end. Devuelve respuestas
// con la misma forma que la API v2 real (https://world.openfoodfacts.org/api/v2/product/<código>.json).
import http from 'node:http';
import { CODE_FULL, CODE_PARTIAL } from './fixtures.js';

const PORT = Number(process.env.MOCK_OFF_PORT || 3101);
let requests = 0;

const products = {
    [CODE_FULL]: {
        code: CODE_FULL,
        product_name_es: 'Yogur griego natural',
        brands: 'Granja Ejemplo',
        serving_size: '125 g',
        serving_quantity: 125,
        serving_quantity_unit: 'g',
        nutriments: { 'energy-kcal_100g': 115, 'energy-kj_100g': 481, proteins_100g: 6.5, carbohydrates_100g: 4, fat_100g: 8, fiber_100g: 0 }
    },
    [CODE_PARTIAL]: {
        code: CODE_PARTIAL,
        product_name_es: 'Galletas de avena',
        brands: 'Horno Ejemplo',
        nutriments: { 'energy-kcal_100g': 460, carbohydrates_100g: 65 }
    }
};

http
    .createServer((req, res) => {
        if (req.url === '/__requests') {
            res.writeHead(200, { 'content-type': 'application/json' });
            return res.end(JSON.stringify({ requests }));
        }
        if (req.url === '/') {
            res.writeHead(200);
            return res.end('ok');
        }
        const m = req.url.match(/^\/api\/v2\/product\/(\d+)\.json/);
        if (!m) {
            res.writeHead(404);
            return res.end();
        }
        requests++;
        const product = products[m[1]];
        res.writeHead(product ? 200 : 404, { 'content-type': 'application/json' });
        res.end(JSON.stringify(product ? { code: m[1], status: 1, status_verbose: 'product found', product } : { code: m[1], status: 0, status_verbose: 'product not found' }));
    })
    .listen(PORT, () => console.log(`mock OFF en ${PORT}`));
