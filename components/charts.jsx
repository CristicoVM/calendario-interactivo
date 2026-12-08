'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { fmt } from './ui.jsx';

function useWidth() {
    const ref = useRef(null);
    const [width, setWidth] = useState(0);
    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
        ro.observe(el);
        return () => ro.disconnect();
    }, []);
    return [ref, width];
}

/** Marcas "redondas" para el eje Y. */
export function niceTicks(min, max, count = 4) {
    if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
    if (min === max) {
        const pad = Math.abs(min) * 0.05 || 1;
        min -= pad;
        max += pad;
    }
    const span = max - min;
    const raw = span / count;
    const mag = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
    const start = Math.floor(min / step) * step;
    const end = Math.ceil(max / step) * step;
    const ticks = [];
    for (let v = start; v <= end + step / 2; v += step) ticks.push(Math.round(v * 1000) / 1000);
    return ticks;
}

const PAD = { top: 12, right: 8, bottom: 24, left: 40 };

function Tooltip({ x, y, width, children }) {
    const left = Math.min(Math.max(x, 70), width - 70);
    return (
        <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs shadow-lg"
            style={{ left, top: Math.max(0, y - 8) }}
        >
            {children}
        </div>
    );
}

function SrTable({ caption, rows, headers }) {
    return (
        <table className="sr-only">
            <caption>{caption}</caption>
            <thead>
                <tr>
                    {headers.map((h) => (
                        <th key={h}>{h}</th>
                    ))}
                </tr>
            </thead>
            <tbody>
                {rows.map((r, i) => (
                    <tr key={i}>
                        {r.map((c, j) => (
                            <td key={j}>{c}</td>
                        ))}
                    </tr>
                ))}
            </tbody>
        </table>
    );
}

/**
 * Barras verticales con línea de referencia opcional (objetivo).
 * data: [{ key, label, value, tooltip }]
 */
export function BarChart({ data, target, height = 180, unit = '', caption, color = 'var(--primary)', colorFor, xLabelEvery }) {
    const [ref, width] = useWidth();
    const [hover, setHover] = useState(null);
    const maxV = Math.max(target ?? 0, ...data.map((d) => d.value), 1);
    const ticks = niceTicks(0, maxV * 1.05, 4);
    const yMax = ticks.at(-1);
    const innerW = Math.max(0, width - PAD.left - PAD.right);
    const innerH = height - PAD.top - PAD.bottom;
    const slot = data.length ? innerW / data.length : 0;
    const barW = Math.max(2, Math.min(28, slot - 2));
    const y = (v) => PAD.top + innerH - (v / yMax) * innerH;
    const every = xLabelEvery ?? Math.max(1, Math.ceil(data.length / Math.max(1, Math.floor(innerW / 44))));

    return (
        <figure className="relative" ref={ref}>
            {width > 0 && (
                <svg width={width} height={height} role="img" aria-label={caption} onPointerLeave={() => setHover(null)}>
                    {ticks.map((t) => (
                        <g key={t}>
                            <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--chart-grid)" />
                            <text x={PAD.left - 6} y={y(t)} dy="0.32em" textAnchor="end" fontSize="10" fill="var(--muted)">
                                {fmt(t)}
                            </text>
                        </g>
                    ))}
                    {data.map((d, i) => {
                        const x = PAD.left + i * slot + (slot - barW) / 2;
                        const h = Math.max(0, y(0) - y(d.value));
                        const r = Math.min(4, barW / 2, h);
                        const fill = colorFor ? colorFor(d) : color;
                        return (
                            <g key={d.key}>
                                {d.value > 0 && (
                                    <path
                                        d={`M${x},${y(0)} V${y(d.value) + r} Q${x},${y(d.value)} ${x + r},${y(d.value)} H${x + barW - r} Q${x + barW},${y(d.value)} ${x + barW},${y(d.value) + r} V${y(0)} Z`}
                                        fill={fill}
                                        opacity={hover == null || hover === i ? 1 : 0.55}
                                    />
                                )}
                                {i % every === 0 && (
                                    <text x={x + barW / 2} y={height - 6} textAnchor="middle" fontSize="10" fill="var(--muted)">
                                        {d.label}
                                    </text>
                                )}
                                <rect
                                    x={PAD.left + i * slot}
                                    y={PAD.top}
                                    width={slot}
                                    height={innerH}
                                    fill="transparent"
                                    onPointerEnter={() => setHover(i)}
                                    onPointerDown={() => setHover(i)}
                                />
                            </g>
                        );
                    })}
                    {target > 0 && (
                        <g>
                            <line x1={PAD.left} x2={width - PAD.right} y1={y(target)} y2={y(target)} stroke="var(--fg)" strokeDasharray="4 4" strokeWidth="1.5" opacity="0.6" />
                            <text x={width - PAD.right} y={y(target) - 4} textAnchor="end" fontSize="10" fill="var(--fg)" opacity="0.8">
                                Objetivo {fmt(target)}
                            </text>
                        </g>
                    )}
                    <line x1={PAD.left} x2={width - PAD.right} y1={y(0)} y2={y(0)} stroke="var(--border)" />
                </svg>
            )}
            {hover != null && data[hover] && (
                <Tooltip x={PAD.left + hover * slot + slot / 2} y={y(data[hover].value)} width={width}>
                    {data[hover].tooltip ?? (
                        <>
                            <p className="font-semibold">{data[hover].label}</p>
                            <p>
                                {fmt(data[hover].value)} {unit}
                            </p>
                        </>
                    )}
                </Tooltip>
            )}
            <SrTable caption={caption} headers={['Fecha', `Valor ${unit}`]} rows={data.map((d) => [d.label, fmt(d.value)])} />
        </figure>
    );
}

/**
 * Línea temporal. points: [{ x (número de días), label, value, avg? }]
 */
export function LineChart({ points, height = 200, unit = '', caption, color = 'var(--protein)', avgColor = 'var(--fg)', showAvg = false, decimals = 1 }) {
    const [ref, width] = useWidth();
    const [hover, setHover] = useState(null);
    const values = points.flatMap((p) => [p.value, showAvg ? p.avg : null]).filter((v) => v != null);
    const ticks = useMemo(() => niceTicks(Math.min(...values), Math.max(...values), 4), [values.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
    const innerW = Math.max(0, width - PAD.left - PAD.right);
    const innerH = height - PAD.top - PAD.bottom;
    const xMin = points[0]?.x ?? 0;
    const xMax = points.at(-1)?.x ?? 1;
    const sx = (x) => PAD.left + (xMax === xMin ? innerW / 2 : ((x - xMin) / (xMax - xMin)) * innerW);
    const sy = (v) => PAD.top + innerH - ((v - ticks[0]) / (ticks.at(-1) - ticks[0])) * innerH;
    const path = (key) =>
        points
            .filter((p) => p[key] != null)
            .map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(p[key]).toFixed(1)}`)
            .join(' ');
    const labelIdx = points.length <= 1 ? [0] : [0, Math.floor((points.length - 1) / 2), points.length - 1];

    const onMove = (e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const px = e.clientX - rect.left;
        let best = 0;
        let bestD = Infinity;
        points.forEach((p, i) => {
            const d = Math.abs(sx(p.x) - px);
            if (d < bestD) {
                bestD = d;
                best = i;
            }
        });
        setHover(best);
    };

    return (
        <figure className="relative" ref={ref}>
            {width > 0 && points.length > 0 && (
                <svg width={width} height={height} role="img" aria-label={caption} onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)} style={{ touchAction: 'pan-y' }}>
                    {ticks.map((t) => (
                        <g key={t}>
                            <line x1={PAD.left} x2={width - PAD.right} y1={sy(t)} y2={sy(t)} stroke="var(--chart-grid)" />
                            <text x={PAD.left - 6} y={sy(t)} dy="0.32em" textAnchor="end" fontSize="10" fill="var(--muted)">
                                {fmt(t, t % 1 ? 1 : 0)}
                            </text>
                        </g>
                    ))}
                    {[...new Set(labelIdx)].map((i) => (
                        <text key={i} x={sx(points[i].x)} y={height - 6} fontSize="10" fill="var(--muted)" textAnchor={i === 0 && points.length > 1 ? 'start' : i === points.length - 1 && points.length > 1 ? 'end' : 'middle'}>
                            {points[i].label}
                        </text>
                    ))}
                    {showAvg && <path d={path('avg')} fill="none" stroke={avgColor} strokeWidth="2" opacity="0.5" strokeLinejoin="round" />}
                    <path d={path('value')} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
                    {points.map((p, i) => (
                        <circle key={i} cx={sx(p.x)} cy={sy(p.value)} r={hover === i ? 5 : points.length > 40 ? 0 : 3} fill={color} stroke="var(--surface)" strokeWidth="2" />
                    ))}
                    {hover != null && <line x1={sx(points[hover].x)} x2={sx(points[hover].x)} y1={PAD.top} y2={PAD.top + innerH} stroke="var(--muted)" strokeDasharray="3 3" />}
                </svg>
            )}
            {hover != null && points[hover] && (
                <Tooltip x={sx(points[hover].x)} y={sy(points[hover].value)} width={width}>
                    <p className="font-semibold">{points[hover].label}</p>
                    <p>
                        {fmt(points[hover].value, decimals)} {unit}
                    </p>
                    {showAvg && points[hover].avg != null && (
                        <p className="text-muted">
                            Media 7 días: {fmt(points[hover].avg, decimals)} {unit}
                        </p>
                    )}
                </Tooltip>
            )}
            <SrTable caption={caption} headers={['Fecha', `Valor ${unit}`]} rows={points.map((p) => [p.label, fmt(p.value, decimals)])} />
        </figure>
    );
}

/** Anillo de progreso (calorías). */
export function Ring({ value, max, size = 148, stroke = 12, children, label }) {
    const r = (size - stroke) / 2;
    const c = 2 * Math.PI * r;
    const pct = max > 0 ? Math.min(1, value / max) : 0;
    const over = max > 0 && value > max * 1.1;
    return (
        <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={label}>
            <svg width={size} height={size} className="-rotate-90">
                <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--surface-2)" strokeWidth={stroke} fill="none" />
                <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={r}
                    stroke={over ? 'var(--bad)' : 'var(--primary)'}
                    strokeWidth={stroke}
                    fill="none"
                    strokeLinecap="round"
                    strokeDasharray={c}
                    strokeDashoffset={c * (1 - pct)}
                    style={{ transition: 'stroke-dashoffset 0.6s ease' }}
                />
            </svg>
            <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
        </div>
    );
}

/** Barra apilada de reparto de energía por macronutriente, con leyenda y etiquetas. */
export function MacroSplitBar({ split }) {
    const items = [
        { key: 'protein', label: 'Proteína', color: 'var(--protein)' },
        { key: 'carbs', label: 'Carbohidratos', color: 'var(--carbs)' },
        { key: 'fat', label: 'Grasa', color: 'var(--fat)' }
    ];
    const total = split.protein + split.carbs + split.fat;
    return (
        <div>
            <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-surface-2" role="img" aria-label={items.map((i) => `${i.label} ${Math.round(split[i.key])} %`).join(', ')}>
                {total > 0 && items.map((i) => <div key={i.key} style={{ width: `${split[i.key]}%`, background: i.color }} />)}
            </div>
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                {items.map((i) => (
                    <li key={i.key} className="flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-sm" style={{ background: i.color }} aria-hidden />
                        <span className="text-muted">{i.label}</span>
                        <span className="font-semibold">{Math.round(split[i.key])} %</span>
                    </li>
                ))}
            </ul>
        </div>
    );
}

/** Barras horizontales con franja de referencia (p. ej. 10–20 series/semana). */
export function RangeBars({ rows, refMin, refMax, unit = '', max: maxProp }) {
    const max = Math.max(maxProp ?? 0, refMax ?? 0, ...rows.map((r) => r.value)) * 1.05 || 1;
    return (
        <ul className="grid gap-2.5">
            {rows.map((r) => {
                const inRange = refMin == null || (r.value >= refMin && r.value <= refMax);
                return (
                    <li key={r.key} className="grid grid-cols-[6.5rem_1fr_3.5rem] items-center gap-2 text-sm">
                        <span className="truncate text-muted">{r.label}</span>
                        <div className="relative h-3 rounded-full bg-surface-2">
                            {refMin != null && (
                                <div className="absolute inset-y-0 rounded-full bg-good-soft" style={{ left: `${(refMin / max) * 100}%`, width: `${((refMax - refMin) / max) * 100}%` }} aria-hidden />
                            )}
                            <div className="absolute inset-y-0.5 left-0 rounded-full" style={{ width: `${Math.max(0, (r.value / max) * 100)}%`, background: inRange ? 'var(--primary)' : 'var(--warn)' }} />
                        </div>
                        <span className="text-right font-semibold">
                            {fmt(r.value, r.value % 1 ? 1 : 0)}
                            {unit}
                        </span>
                    </li>
                );
            })}
        </ul>
    );
}
