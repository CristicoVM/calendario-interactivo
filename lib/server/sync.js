// Documento sincronizado por usuario: { rev, updatedAt, data }.
// Escritura con control de concurrencia optimista: el cliente envía la revisión
// en la que se basa; si otro dispositivo escribió antes, se responde 409 con los
// datos actuales para que el cliente los fusione y vuelva a intentarlo.

import { migrate, ValidationError } from '../state.js';
import { dataKey } from './auth.js';
import { HttpError } from './http.js';
import { getStorage } from './storage.js';

export const MAX_SYNC_BYTES = 4 * 1024 * 1024;

export async function readSyncDoc(uid) {
    const storage = await getStorage();
    const res = await storage.get(dataKey(uid));
    return res ? { ...res.value, etag: res.etag } : { rev: 0, updatedAt: null, data: null, etag: null };
}

export async function writeSyncDoc(uid, baseRev, data) {
    let clean;
    try {
        clean = migrate(data);
    } catch (e) {
        throw new HttpError(e instanceof ValidationError ? e.errors[0] : 'Datos no válidos.', 400);
    }
    const storage = await getStorage();
    const current = await readSyncDoc(uid);
    if ((current.rev ?? 0) !== baseRev) return { conflict: true, current };
    const doc = { rev: (current.rev ?? 0) + 1, updatedAt: new Date().toISOString(), data: clean };
    const res = current.etag ? await storage.put(dataKey(uid), doc, { ifMatch: current.etag }) : await storage.put(dataKey(uid), doc, { ifNew: true });
    if (!res.ok) return { conflict: true, current: await readSyncDoc(uid) };
    return { conflict: false, rev: doc.rev, updatedAt: doc.updatedAt };
}
