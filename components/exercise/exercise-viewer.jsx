'use client';

import { useEffect, useRef, useState } from 'react';
import { Pause, Play, Rotate3d, RotateCcw } from 'lucide-react';
import { getAnimation } from '../../lib/avatar/animations.js';
import { cx } from '../ui.jsx';

const VIEWS = [
    ['front', 'Frente'],
    ['side', 'Lado'],
    ['back', 'Detrás'],
    ['diag', '3/4']
];

/**
 * Visor 3D de un ejercicio: la figura repite el movimiento en bucle, se
 * puede girar 360° arrastrando, y los músculos trabajados se marcan.
 */
export function ExerciseViewer({ animKey, primary = [], secondary = [], className, compact = false }) {
    const canvasRef = useRef(null);
    const stageRef = useRef(null);
    const [failed, setFailed] = useState(false);
    const [ready, setReady] = useState(false);
    const [bodyReady, setBodyReady] = useState(false);
    const [playing, setPlaying] = useState(true);
    const [slow, setSlow] = useState(false);
    const [spin, setSpin] = useState(false);
    const [view, setView] = useState(null);

    useEffect(() => {
        let cancelled = false;
        let stage = null;
        (async () => {
            try {
                const { createStage } = await import('../../lib/avatar/stage.js');
                if (cancelled || !canvasRef.current) return;
                stage = createStage(canvasRef.current, { onError: () => !cancelled && setFailed(true) });
                stageRef.current = stage;
                stage.ready.then(() => !cancelled && setBodyReady(true));
                if (typeof window !== 'undefined') window.__exerciseStage = stage;
                setReady(true);
            } catch {
                if (!cancelled) setFailed(true);
            }
        })();
        return () => {
            cancelled = true;
            stage?.dispose();
            stageRef.current = null;
        };
    }, []);

    const primaryKey = primary.join(',');
    const secondaryKey = secondary.join(',');
    useEffect(() => {
        const anim = getAnimation(animKey);
        if (!ready || !stageRef.current || !anim) return;
        stageRef.current.setAnimation(anim, { primary, secondary });
        setView(null);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ready, animKey, primaryKey, secondaryKey]);

    useEffect(() => stageRef.current?.setPlaying(playing), [playing, ready]);
    useEffect(() => stageRef.current?.setSpeed(slow ? 0.5 : 1), [slow, ready]);
    useEffect(() => stageRef.current?.setAutoRotate(spin), [spin, ready]);

    const pickView = (v) => {
        setView(v);
        setSpin(false);
        stageRef.current?.setView(v);
    };

    if (failed) {
        return (
            <div className={cx('grid aspect-[4/3] place-items-center rounded-2xl bg-surface-2 p-4 text-center text-sm text-muted', className)}>
                No se pudo mostrar la animación 3D (navegador sin 3D o sin conexión). Sigue los pasos escritos de abajo.
            </div>
        );
    }

    return (
        <div className={cx('relative overflow-hidden rounded-2xl bg-gradient-to-b from-surface-2 to-surface', className)} data-testid="exercise-viewer">
            <canvas
                ref={canvasRef}
                className={cx('block w-full touch-none select-none', compact ? 'aspect-[4/3]' : 'aspect-[4/3] md:aspect-[16/10]')}
                aria-label="Animación 3D del ejercicio. Arrastra para girar la figura."
                role="img"
            />
            {!bodyReady && (
                <div className="absolute inset-0 grid place-items-center text-sm text-muted" role="status">
                    Cargando modelo 3D…
                </div>
            )}
            <p className="pointer-events-none absolute left-3 top-2.5 flex items-center gap-1.5 text-[11px] font-medium text-muted">
                <Rotate3d className="h-3.5 w-3.5" aria-hidden /> Arrastra para girar 360°
            </p>
            <div className="pointer-events-none absolute right-3 top-2.5 flex flex-col items-end gap-1 text-[11px] font-medium text-muted">
                <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#dc3a22]" aria-hidden /> Principal
                </span>
                {secondary.length > 0 && (
                    <span className="flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#f0a08a]" aria-hidden /> Secundario
                    </span>
                )}
            </div>
            <div className="absolute inset-x-2 bottom-2 flex items-center gap-1.5">
                <ViewerButton onClick={() => setPlaying((p) => !p)} label={playing ? 'Pausar' : 'Reproducir'}>
                    {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </ViewerButton>
                <ViewerButton onClick={() => setSlow((s) => !s)} label="Cámara lenta" pressed={slow}>
                    <span className="text-xs font-bold">{slow ? '0,5×' : '1×'}</span>
                </ViewerButton>
                <ViewerButton onClick={() => setSpin((s) => !s)} label="Girar automáticamente" pressed={spin}>
                    <RotateCcw className="h-4 w-4" />
                </ViewerButton>
                <div className="ml-auto flex gap-1 rounded-xl bg-surface/85 p-1 backdrop-blur" role="group" aria-label="Vista">
                    {VIEWS.map(([v, label]) => (
                        <button
                            key={v}
                            type="button"
                            onClick={() => pickView(v)}
                            aria-pressed={view === v}
                            className={cx('rounded-lg px-2 py-1 text-[11px] font-semibold', view === v ? 'bg-primary text-primary-fg' : 'text-muted hover:text-fg')}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}

function ViewerButton({ children, onClick, label, pressed }) {
    return (
        <button
            type="button"
            onClick={onClick}
            aria-label={label}
            aria-pressed={pressed}
            className={cx('grid h-9 min-w-9 place-items-center rounded-xl px-2 backdrop-blur', pressed ? 'bg-primary text-primary-fg' : 'bg-surface/85 text-fg')}
        >
            {children}
        </button>
    );
}
