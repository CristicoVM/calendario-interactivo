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

// Proveedor OAuth falso (Google, Microsoft, GitHub, Facebook comparten forma).
// La prueba elige el usuario con las cookies mock_email / mock_verified / mock_deny.
function oauth(req, res) {
    const url = new URL(req.url, 'http://localhost');
    const [, , provider, step] = url.pathname.split('/');
    const json = (body, status = 200) => {
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify(body));
    };
    const decode = (token) => JSON.parse(Buffer.from(String(token).replace(/^Bearer /, ''), 'base64url').toString());
    if (step === 'authorize') {
        const back = new URL(url.searchParams.get('redirect_uri'));
        // Identidad elegida por la prueba en una cookie (las cookies de localhost no dependen del puerto)
        const cookie = Object.fromEntries((req.headers.cookie || '').split(';').map((c) => c.trim().split('=').map(decodeURIComponent)));
        if (cookie.mock_deny) back.searchParams.set('error', 'access_denied');
        else {
            const who = { email: cookie.mock_email || 'oauth@example.com', verified: cookie.mock_verified !== '0', provider };
            back.searchParams.set('code', Buffer.from(JSON.stringify(who)).toString('base64url'));
        }
        back.searchParams.set('state', url.searchParams.get('state'));
        res.writeHead(302, { location: back.toString() });
        return res.end();
    }
    if (step === 'token') {
        let body = '';
        req.on('data', (c) => (body += c));
        req.on('end', () => json({ access_token: new URLSearchParams(body).get('code'), token_type: 'Bearer' }));
        return;
    }
    const who = decode(req.headers.authorization);
    if (step === 'userinfo') return json({ sub: `${who.provider}-${who.email}`, id: `${who.provider}-${who.email}`, email: who.email, email_verified: who.verified });
    if (step === 'emails') return json([{ email: who.email, primary: true, verified: who.verified }]);
    json({}, 404);
}

// Resend falso: guarda los correos y la prueba los lee con GET /resend/outbox?to=<email>.
const outbox = [];
function resend(req, res) {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'POST' && url.pathname === '/resend/emails') {
        let body = '';
        req.on('data', (c) => (body += c));
        req.on('end', () => {
            outbox.push(JSON.parse(body));
            res.writeHead(200, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ id: `mail-${outbox.length}` }));
        });
        return;
    }
    const to = url.searchParams.get('to');
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(outbox.filter((m) => m.to.includes(to))));
}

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
        if (req.url.startsWith('/oauth/')) return oauth(req, res);
        if (req.url.startsWith('/resend/')) return resend(req, res);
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
