// Almacenamiento clave-valor del servidor (cuentas y datos sincronizados).
//
// - En Netlify usa Netlify Blobs (sin configuración: el runtime aporta el contexto).
// - En local o en un servidor propio usa archivos JSON en DATA_DIR (por defecto ./.data).
// - Las pruebas usan createMemoryStorage().
//
// Todas las implementaciones ofrecen escritura condicional (ifMatch / ifNew) para
// que dos dispositivos que sincronizan a la vez no se pisen los datos.

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const etagOf = (text) => createHash('sha1').update(text).digest('hex');

export function createMemoryStorage() {
    const map = new Map();
    return {
        driver: 'memory',
        async get(key) {
            const text = map.get(key);
            return text == null ? null : { value: JSON.parse(text), etag: etagOf(text) };
        },
        async put(key, value, { ifMatch, ifNew } = {}) {
            const current = map.get(key);
            if (ifNew && current != null) return { ok: false };
            if (ifMatch && (current == null || etagOf(current) !== ifMatch)) return { ok: false };
            const text = JSON.stringify(value);
            map.set(key, text);
            return { ok: true, etag: etagOf(text) };
        },
        async delete(key) {
            map.delete(key);
        }
    };
}

export function createFileStorage(dir) {
    const fileFor = (key) => path.join(dir, `${key.replace(/[^a-zA-Z0-9_-]/g, (c) => `~${c.charCodeAt(0).toString(16)}`)}.json`);
    const readText = (file) => {
        try {
            return fs.readFileSync(file, 'utf8');
        } catch (e) {
            if (e.code === 'ENOENT') return null;
            throw e;
        }
    };
    return {
        driver: 'file',
        async get(key) {
            const text = readText(fileFor(key));
            return text == null ? null : { value: JSON.parse(text), etag: etagOf(text) };
        },
        // Lectura, comprobación y escritura son síncronas: atómicas dentro de un proceso.
        async put(key, value, { ifMatch, ifNew } = {}) {
            fs.mkdirSync(dir, { recursive: true });
            const file = fileFor(key);
            const current = readText(file);
            if (ifNew && current != null) return { ok: false };
            if (ifMatch && (current == null || etagOf(current) !== ifMatch)) return { ok: false };
            const text = JSON.stringify(value);
            const tmp = `${file}.${process.pid}.tmp`;
            fs.writeFileSync(tmp, text, { mode: 0o600 });
            fs.renameSync(tmp, file);
            return { ok: true, etag: etagOf(text) };
        },
        async delete(key) {
            fs.rmSync(fileFor(key), { force: true });
        }
    };
}

export async function createNetlifyStorage() {
    const { getStore } = await import('@netlify/blobs');
    const store = getStore({ name: 'nutrifit', consistency: 'strong' });
    return {
        driver: 'netlify',
        async get(key) {
            const res = await store.getWithMetadata(key, { type: 'json' });
            return res ? { value: res.data, etag: res.etag } : null;
        },
        async put(key, value, { ifMatch, ifNew } = {}) {
            const opts = ifMatch ? { onlyIfMatch: ifMatch } : ifNew ? { onlyIfNew: true } : {};
            const res = await store.setJSON(key, value, opts);
            // Versiones sin escritura condicional devuelven undefined: se considera escrito.
            if (res && res.modified === false) return { ok: false };
            return { ok: true, etag: res?.etag };
        },
        async delete(key) {
            await store.delete(key);
        }
    };
}

export function storageDriverName() {
    const forced = process.env.STORAGE_DRIVER;
    if (forced) return forced;
    if (globalThis.netlifyBlobsContext || process.env.NETLIFY_BLOBS_CONTEXT) return 'netlify';
    return 'file';
}

let instance = null;
let override = null;

/** Para pruebas: fuerza una implementación concreta (o null para volver a la normal). */
export function setStorageForTests(storage) {
    override = storage;
}

export async function getStorage() {
    if (override) return override;
    if (instance) return instance;
    const driver = storageDriverName();
    if (driver === 'netlify') instance = await createNetlifyStorage();
    else if (driver === 'memory') instance = createMemoryStorage();
    else instance = createFileStorage(path.resolve(process.env.DATA_DIR || '.data'));
    return instance;
}
