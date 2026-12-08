'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CameraOff, ImagePlus, PackageSearch, RotateCcw, ScanBarcode, Star } from 'lucide-react';
import { barcodeVariants, canonicalBarcode, cleanBarcode, isValidGtin } from '../../lib/barcode.js';
import { cameraErrorMessage, cameraSupported, decodeImageFile, startCameraScan } from '../../lib/barcode-reader.js';
import { saveCustomFood } from '../../lib/state.js';
import { Alert, Badge, Button, Field, NumberInput } from '../ui.jsx';
import { QuantityPanel } from './quantity-panel.jsx';

/**
 * Escanear el código de barras de un producto envasado y añadirlo.
 * Busca primero en los productos ya escaneados (funciona sin conexión) y después
 * en Open Food Facts a través del servidor.
 */
export function BarcodeTab({ state, mealType, onMealType, onSave, onManual }) {
    const [phase, setPhase] = useState('scan'); // scan | loading | result | notfound | error
    const [code, setCode] = useState(null);
    const [result, setResult] = useState(null);
    const [error, setError] = useState(null);

    const lookup = useCallback(
        async (raw) => {
            const c = canonicalBarcode(raw);
            setCode(c);
            setError(null);
            const variants = barcodeVariants(c);
            const saved = state.customFoods.find((f) => f.barcode && variants.includes(f.barcode));
            if (saved) {
                setResult({ found: true, complete: true, warnings: [], missing: [], food: saved, saved: true });
                setPhase('result');
                return;
            }
            setPhase('loading');
            try {
                const res = await fetch(`/api/food/barcode?code=${encodeURIComponent(c)}`);
                const json = await res.json().catch(() => ({}));
                if (res.status === 404) {
                    setResult(null);
                    setPhase('notfound');
                    return;
                }
                if (!res.ok) throw new Error(json.error || 'No se pudo buscar el producto.');
                setResult(json);
                setPhase(json.complete ? 'result' : 'notfound');
            } catch (e) {
                setError(e.message === 'Failed to fetch' ? 'Sin conexión. Comprueba tu red o introduce los datos manualmente.' : e.message);
                setPhase('error');
            }
        },
        [state.customFoods]
    );

    const reset = () => {
        setPhase('scan');
        setResult(null);
        setCode(null);
        setError(null);
    };

    if (phase === 'scan') return <Scanner onCode={lookup} />;

    if (phase === 'loading') {
        return (
            <div className="grid place-items-center gap-3 py-12 text-center" role="status">
                <PackageSearch className="h-8 w-8 animate-pulse text-primary" aria-hidden />
                <p className="text-sm font-medium">Buscando el producto {code}…</p>
            </div>
        );
    }

    if (phase === 'error') {
        return (
            <div className="grid gap-3">
                <Alert tone="bad" title="No se pudo buscar el producto">
                    {error}
                </Alert>
                <div className="grid gap-2 sm:grid-cols-3">
                    <Button onClick={() => lookup(code)}>Reintentar</Button>
                    <Button variant="outline" onClick={() => onManual({ barcode: code })}>
                        Introducir datos
                    </Button>
                    <Button variant="ghost" onClick={reset}>
                        <RotateCcw className="h-4 w-4" aria-hidden /> Escanear otro
                    </Button>
                </div>
            </div>
        );
    }

    if (phase === 'notfound') {
        const partial = result?.found;
        return (
            <div className="grid gap-3" data-testid="barcode-notfound">
                <Alert tone="warn" title={partial ? 'Faltan datos nutricionales' : 'Producto no encontrado'}>
                    {partial
                        ? `«${result.food.name}» está en la base de datos pero sin todos sus valores nutricionales. Complétalos con la etiqueta del envase; se guardará para la próxima vez.`
                        : `El código ${code} no está en Open Food Facts. Puedes añadirlo con los datos de la etiqueta y quedará guardado para escanearlo la próxima vez.`}
                </Alert>
                <div className="grid gap-2 sm:grid-cols-2">
                    <Button onClick={() => onManual({ barcode: code, name: partial ? result.food.name : '', brand: result?.food?.brand, per100: partial ? result.food.per100 : null, missing: result?.missing ?? [] })}>
                        Introducir datos de la etiqueta
                    </Button>
                    <Button variant="ghost" onClick={reset}>
                        <RotateCcw className="h-4 w-4" aria-hidden /> Escanear otro
                    </Button>
                </div>
            </div>
        );
    }

    const food = result.food;
    return (
        <QuantityPanel
            food={food}
            mealType={mealType}
            onMealType={onMealType}
            onBack={reset}
            onSubmit={(grams) =>
                onSave(
                    [{ name: food.name, grams, per100: food.per100, source: 'barcode', foodId: `barcode-${food.barcode}` }],
                    result.saved ? undefined : (s) => saveCustomFood(s, { ...food, id: `barcode-${food.barcode}` })
                )
            }
            extra={
                <div className="grid gap-2 text-xs text-muted" data-testid="barcode-result">
                    <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="neutral">
                            <ScanBarcode className="h-3 w-3" aria-hidden /> {food.barcode}
                        </Badge>
                        {result.saved ? (
                            <Badge tone="primary">
                                <Star className="h-3 w-3" aria-hidden /> Guardado en tus productos
                            </Badge>
                        ) : (
                            <span>Datos de Open Food Facts (base colaborativa, licencia ODbL). Se guardará en tus productos.</span>
                        )}
                    </div>
                    {result.warnings?.map((w) => (
                        <Alert key={w} tone="warn">
                            {w}
                        </Alert>
                    ))}
                </div>
            }
        />
    );
}

function Scanner({ onCode }) {
    const videoRef = useRef(null);
    const fileRef = useRef(null);
    const [camera, setCamera] = useState(cameraSupported() ? 'starting' : 'unsupported'); // starting | on | error | unsupported | off
    const [cameraError, setCameraError] = useState(null);
    const [manual, setManual] = useState('');
    const [manualError, setManualError] = useState(null);
    const [imageStatus, setImageStatus] = useState(null);
    const doneRef = useRef(false);

    const handleCode = useCallback(
        (text) => {
            if (doneRef.current || !isValidGtin(text)) return;
            doneRef.current = true;
            navigator.vibrate?.(60);
            onCode(cleanBarcode(text));
        },
        [onCode]
    );

    useEffect(() => {
        if (camera !== 'starting') return undefined;
        let controls = null;
        let cancelled = false;
        startCameraScan(videoRef.current, handleCode)
            .then((c) => {
                if (cancelled) c.stop();
                else {
                    controls = c;
                    setCamera('on');
                }
            })
            .catch((e) => {
                if (cancelled) return;
                setCameraError(cameraErrorMessage(e));
                setCamera('error');
            });
        return () => {
            cancelled = true;
            controls?.stop();
        };
    }, [camera, handleCode]);

    const fromImage = async (file) => {
        if (!file) return;
        setImageStatus('reading');
        const text = await decodeImageFile(file);
        if (fileRef.current) fileRef.current.value = '';
        if (text && isValidGtin(text)) {
            setImageStatus(null);
            handleCode(text);
        } else {
            setImageStatus('notfound');
        }
    };

    const submitManual = (e) => {
        e.preventDefault();
        const c = cleanBarcode(manual);
        if (!isValidGtin(c)) {
            setManualError('Código no válido. Escribe los 8 o 13 dígitos que aparecen bajo las barras.');
            return;
        }
        setManualError(null);
        handleCode(c);
    };

    return (
        <div className="grid gap-4">
            <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-black">
                <video ref={videoRef} className="h-full w-full object-cover" muted playsInline aria-label="Vista de la cámara" data-testid="barcode-video" />
                {camera === 'on' && (
                    <div className="pointer-events-none absolute inset-0 grid place-items-center" aria-hidden>
                        <div className="relative h-[38%] w-[78%] rounded-xl border-2 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]">
                            <span className="scan-line absolute inset-x-3 top-1/2 h-0.5 bg-[var(--primary)]" />
                        </div>
                    </div>
                )}
                {camera !== 'on' && (
                    <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-white">
                        {camera === 'starting' ? (
                            <p role="status">Abriendo la cámara…</p>
                        ) : (
                            <div className="grid justify-items-center gap-2">
                                <CameraOff className="h-7 w-7" aria-hidden />
                                <p>{camera === 'unsupported' ? 'Este navegador no permite usar la cámara aquí. Escanea desde una foto o escribe el código.' : camera === 'off' ? 'Cámara en pausa.' : cameraError}</p>
                                {camera !== 'unsupported' && (
                                    <Button size="sm" variant="secondary" onClick={() => setCamera('starting')}>
                                        Reintentar
                                    </Button>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </div>
            {camera === 'on' && <p className="-mt-2 text-center text-xs text-muted">Centra el código de barras en el recuadro. Se detecta solo.</p>}

            <Button variant="outline" onClick={() => fileRef.current?.click()} loading={imageStatus === 'reading'}>
                <ImagePlus className="h-4 w-4" aria-hidden /> Escanear desde una foto
            </Button>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => fromImage(e.target.files?.[0])} data-testid="barcode-image-input" />
            {imageStatus === 'notfound' && (
                <Alert tone="warn">No se encontró ningún código de barras en la foto. Prueba con una imagen más cercana y nítida.</Alert>
            )}

            <form className="grid gap-2" onSubmit={submitManual} noValidate>
                <Field label="O escribe el código" id="bc-manual" error={manualError}>
                    <div className="flex gap-2">
                        <NumberInput id="bc-manual" value={manual} onChange={setManual} decimals={false} placeholder="p. ej. 8410000000000" maxLength={14} />
                        <Button type="submit" variant="secondary" disabled={manual.length < 8}>
                            Buscar
                        </Button>
                    </div>
                </Field>
            </form>
        </div>
    );
}
