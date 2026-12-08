'use client';
// Lectura de códigos de barras con la cámara o desde una foto (zxing, carga diferida).
// Se usa la misma librería en todos los navegadores (incluido Safari en iPhone,
// que no tiene BarcodeDetector) para que el comportamiento sea idéntico.

let modPromise = null;

async function load() {
    modPromise ??= Promise.all([import('@zxing/browser'), import('@zxing/library')]);
    const [browser, lib] = await modPromise;
    const hints = new Map();
    hints.set(lib.DecodeHintType.POSSIBLE_FORMATS, [lib.BarcodeFormat.EAN_13, lib.BarcodeFormat.EAN_8, lib.BarcodeFormat.UPC_A, lib.BarcodeFormat.UPC_E]);
    hints.set(lib.DecodeHintType.TRY_HARDER, true);
    return { browser, lib, hints };
}

export function cameraSupported() {
    return typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
}

/**
 * Empieza a leer desde la cámara trasera. Llama a onCode(texto) con cada lectura.
 * Devuelve { stop() }.
 */
export async function startCameraScan(video, onCode) {
    const { browser, hints } = await load();
    const reader = new browser.BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 120, delayBetweenScanSuccess: 600 });
    const controls = await reader.decodeFromConstraints(
        { audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } },
        video,
        (result) => {
            if (result) onCode(result.getText());
        }
    );
    return { stop: () => controls.stop() };
}

/** Lee un código de barras de una imagen. Devuelve el texto o null si no encuentra ninguno. */
export async function decodeImageFile(file) {
    const { browser, hints } = await load();
    const reader = new browser.BrowserMultiFormatReader(hints);
    const url = URL.createObjectURL(file);
    try {
        const result = await reader.decodeFromImageUrl(url);
        return result?.getText() ?? null;
    } catch {
        return null;
    } finally {
        URL.revokeObjectURL(url);
    }
}

/** Traduce los errores de getUserMedia a mensajes útiles. */
export function cameraErrorMessage(err) {
    const name = err?.name ?? '';
    if (name === 'NotAllowedError' || name === 'SecurityError') {
        return 'No hay permiso para usar la cámara. Actívalo en los ajustes del navegador o escanea desde una foto.';
    }
    if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No se ha encontrado ninguna cámara en este dispositivo.';
    if (name === 'NotReadableError') return 'La cámara está siendo usada por otra aplicación.';
    return 'No se pudo iniciar la cámara. Prueba a escanear desde una foto o escribe el código.';
}
