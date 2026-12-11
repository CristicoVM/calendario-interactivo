'use client';
// Prepara una foto para enviarla a la IA: corrige la orientación, reduce a un
// máximo de 1280 px de lado (resolución útil para el modelo) y la comprime en JPEG.

const MAX_SIDE = 1280;

export async function prepareImage(file) {
    if (!file || !file.type?.startsWith('image/')) throw new Error('El archivo seleccionado no es una imagen.');
    if (file.size > 25 * 1024 * 1024) throw new Error('La imagen es demasiado grande (máximo 25 MB).');
    let bitmap;
    try {
        bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
        bitmap = await loadViaImg(file);
    }
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const w = Math.round(bitmap.width * scale);
    const h = Math.round(bitmap.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close?.();
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    return { dataUrl, base64: dataUrl.split(',')[1], mediaType: 'image/jpeg', width: w, height: h };
}

function loadViaImg(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            URL.revokeObjectURL(url);
            resolve(img);
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('No se pudo leer la imagen (formato no compatible, p. ej. HEIC en algunos navegadores).'));
        };
        img.src = url;
    });
}

/**
 * POST JSON. Si el servidor tarda demasiado (corte por tiempo), se reintenta solo
 * `retries` veces antes de mostrar el error: el usuario solo ve «Analizando…».
 */
export async function postJSON(url, body, { signal, retries = 1 } = {}) {
    for (let attempt = 0; ; attempt++) {
        try {
            return await postOnce(url, body, signal);
        } catch (err) {
            if (!err.retryable || attempt >= retries || signal?.aborted) throw err;
            await new Promise((r) => setTimeout(r, 1500));
        }
    }
}

async function postOnce(url, body, signal) {
    let res;
    try {
        res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
    } catch (e) {
        if (e.name === 'AbortError') throw e;
        throw new Error('Sin conexión con el servidor. Revisa tu conexión a internet.');
    }
    let data = null;
    try {
        data = await res.json();
    } catch {
        /* respuesta sin JSON */
    }
    if (!res.ok) {
        const timeout = res.status === 504 || (res.status === 502 && !data?.error);
        const err = new Error(
            data?.error || (timeout ? 'El servidor tardó demasiado en responder. Vuelve a intentarlo en unos segundos o usa «Describir».' : `Error del servidor (${res.status}).`)
        );
        err.retryable = timeout;
        throw err;
    }
    return data;
}
