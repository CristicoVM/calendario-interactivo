'use client';

import { MUSCLES } from '../../lib/training.js';
import { cx } from '../ui.jsx';

// Zonas tocables de cada vista. Cada forma pertenece a un grupo de lib/training.js.
const mirror = (shape) => ({ ...shape, cx: shape.cx != null ? 200 - shape.cx : undefined, d: shape.dm });
const pair = (m, s) => [{ m, ...s }, { m, ...mirror(s) }];

const FRONT = [
    ...pair('shoulders', { cx: 60, cy: 86, rx: 15, ry: 13 }),
    { m: 'chest', d: 'M99 76 C84 72 70 80 71 96 C72 110 86 116 99 112 Z' },
    { m: 'chest', d: 'M101 76 C116 72 130 80 129 96 C128 110 114 116 101 112 Z' },
    ...pair('biceps', { cx: 53, cy: 124, rx: 9, ry: 20 }),
    { m: 'core', d: 'M84 118 Q100 114 116 118 L114 182 Q100 190 86 182 Z' },
    ...pair('quads', { cx: 86, cy: 240, rx: 13, ry: 40 }),
    ...pair('calves', { cx: 85, cy: 325, rx: 8, ry: 26 })
];

const BACK = [
    ...pair('shoulders', { cx: 60, cy: 86, rx: 15, ry: 13 }),
    { m: 'back', d: 'M76 76 Q100 66 124 76 L128 100 Q122 140 108 168 L92 168 Q78 140 72 100 Z' },
    ...pair('triceps', { cx: 53, cy: 124, rx: 9, ry: 20 }),
    ...pair('glutes', { cx: 88, cy: 200, rx: 14, ry: 15 }),
    ...pair('hamstrings', { cx: 86, cy: 254, rx: 12, ry: 32 }),
    ...pair('calves', { cx: 86, cy: 322, rx: 10, ry: 26 })
];

// Silueta común (cabeza, tronco, brazos y piernas).
const SILHOUETTE = [
    'M100 8 a20 22 0 1 1 -0.1 0 Z',
    'M90 48 h20 v16 h-20 Z',
    'M64 70 Q100 58 136 70 L150 82 L140 190 Q100 204 60 190 L50 82 Z',
    'M46 80 Q38 84 40 110 L42 150 L34 205 Q38 212 46 208 L58 152 L62 104 Z',
    'M154 80 Q162 84 160 110 L158 150 L166 205 Q162 212 154 208 L142 152 L138 104 Z',
    'M68 186 Q100 200 132 186 L128 290 L118 370 L104 372 L102 214 L98 214 L96 372 L82 370 L72 290 Z'
];

function View({ title, shapes, selected, onToggle }) {
    return (
        <figure className="flex flex-col items-center">
            <svg viewBox="0 0 200 380" className="h-64 w-auto" role="group" aria-label={`Cuerpo, vista ${title}`}>
                {SILHOUETTE.map((d) => (
                    <path key={d} d={d} className="fill-surface-2" />
                ))}
                {shapes.map((s, i) => {
                    const on = selected.includes(s.m);
                    const props = {
                        className: cx('cursor-pointer stroke-surface transition-colors', on ? 'fill-[#dc3a22]' : 'fill-border hover:fill-[#f0a08a]'),
                        strokeWidth: 2,
                        onClick: () => onToggle(s.m)
                    };
                    return s.d ? <path key={i} d={s.d} {...props} /> : <ellipse key={i} cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} {...props} />;
                })}
            </svg>
            <figcaption className="text-xs text-muted">{title}</figcaption>
        </figure>
    );
}

/** Cuerpo de frente y de espalda: toca un músculo para añadirlo o quitarlo. */
export function BodyMap({ selected, onChange }) {
    const toggle = (m) => onChange(selected.includes(m) ? selected.filter((x) => x !== m) : [...selected, m]);
    return (
        <div data-testid="body-map">
            <div className="grid grid-cols-2 gap-2" aria-hidden>
                <View title="Frente" shapes={FRONT} selected={selected} onToggle={toggle} />
                <View title="Espalda" shapes={BACK} selected={selected} onToggle={toggle} />
            </div>
            <div className="mt-2 flex flex-wrap justify-center gap-1.5" role="group" aria-label="Músculos a entrenar">
                {Object.entries(MUSCLES).map(([id, label]) => (
                    <button
                        key={id}
                        type="button"
                        role="checkbox"
                        aria-checked={selected.includes(id)}
                        onClick={() => toggle(id)}
                        className={cx(
                            'rounded-full border px-2.5 py-1 text-xs font-semibold',
                            selected.includes(id) ? 'border-[#dc3a22] bg-[#dc3a22] text-white' : 'border-border text-muted hover:text-fg'
                        )}
                    >
                        {label}
                    </button>
                ))}
            </div>
        </div>
    );
}
