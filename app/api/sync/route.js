import { requireUser } from '../../../lib/server/auth.js';
import { checkRateLimit, checkSameOrigin, errorResponse, HttpError, readJson } from '../../../lib/server/http.js';
import { MAX_SYNC_BYTES, readSyncDoc, writeSyncDoc } from '../../../lib/server/sync.js';

export const dynamic = 'force-dynamic';

const noStore = { 'Cache-Control': 'no-store' };

export async function GET(request) {
    try {
        const user = await requireUser(request);
        checkRateLimit(request, { bucket: 'sync', key: user.id, max: 120 });
        const known = Number(new URL(request.url).searchParams.get('rev'));
        const doc = await readSyncDoc(user.id);
        if (Number.isFinite(known) && known === doc.rev && known > 0) {
            return Response.json({ rev: doc.rev, unchanged: true }, { headers: noStore });
        }
        return Response.json({ rev: doc.rev, updatedAt: doc.updatedAt, data: doc.data }, { headers: noStore });
    } catch (err) {
        return errorResponse(err);
    }
}

export async function PUT(request) {
    try {
        checkSameOrigin(request);
        const user = await requireUser(request);
        checkRateLimit(request, { bucket: 'sync', key: user.id, max: 120 });
        const body = await readJson(request, MAX_SYNC_BYTES);
        if (!Number.isInteger(body?.baseRev) || body.baseRev < 0) throw new HttpError('Falta la revisión base.', 400);
        const result = await writeSyncDoc(user.id, body.baseRev, body.data);
        if (result.conflict) {
            return Response.json(
                { conflict: true, rev: result.current.rev, updatedAt: result.current.updatedAt, data: result.current.data },
                { status: 409, headers: noStore }
            );
        }
        return Response.json({ rev: result.rev, updatedAt: result.updatedAt }, { headers: noStore });
    } catch (err) {
        return errorResponse(err);
    }
}
