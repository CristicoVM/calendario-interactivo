'use client';

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

let openSheets = 0;
function setBackgroundInert(on) {
    const root = document.getElementById('app-root');
    if (!root) return;
    root.inert = on;
    if (on) root.setAttribute('aria-hidden', 'true');
    else root.removeAttribute('aria-hidden');
}
import { CircleAlert, CircleCheck, Info, LoaderCircle, TriangleAlert, X } from 'lucide-react';

export function cx(...parts) {
    return parts.filter(Boolean).join(' ');
}

const BTN = {
    primary: 'bg-primary text-primary-fg hover:bg-primary-hover',
    secondary: 'bg-primary-soft text-primary hover:brightness-95',
    outline: 'bg-surface-2 text-primary hover:bg-border',
    ghost: 'text-primary hover:bg-surface-2',
    danger: 'bg-bad text-white hover:opacity-90 dark:text-black',
    'danger-ghost': 'text-bad hover:bg-bad-soft'
};
const SIZE = { sm: 'h-9 px-3.5 text-sm gap-1.5', md: 'h-11 px-5 text-[15px] gap-2', lg: 'h-[52px] px-6 text-[17px] gap-2', icon: 'h-10 w-10' };

export function Button({ variant = 'primary', size = 'md', loading = false, className, children, disabled, type = 'button', ...props }) {
    return (
        <button
            type={type}
            disabled={disabled || loading}
            className={cx(
                'inline-flex shrink-0 items-center justify-center rounded-full font-semibold transition active:scale-[0.97] active:opacity-80 disabled:pointer-events-none disabled:opacity-40',
                BTN[variant],
                SIZE[size],
                className
            )}
            {...props}
        >
            {loading && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />}
            {children}
        </button>
    );
}

export function Card({ className, children, ...props }) {
    return (
        <section className={cx('card min-w-0 p-4', className)} {...props}>
            {children}
        </section>
    );
}

export function SectionTitle({ children, action, as: Tag = 'h2', className }) {
    return (
        <div className={cx('mb-3 flex items-center justify-between gap-2', className)}>
            <Tag className="text-[17px] font-semibold tracking-tight">{children}</Tag>
            {action}
        </div>
    );
}

export function Field({ label, error, hint, children, id }) {
    return (
        <div>
            {label && (
                <label htmlFor={id} className="label">
                    {label}
                </label>
            )}
            {children}
            {hint && !error && <p className="mt-1 text-xs text-muted">{hint}</p>}
            {error && (
                <p className="mt-1 text-xs font-medium text-bad" role="alert">
                    {error}
                </p>
            )}
        </div>
    );
}

/** Campo numérico controlado como texto (permite coma decimal y vaciar el campo). */
export function NumberInput({ value, onChange, decimals = true, className, ...props }) {
    return (
        <input
            type="text"
            inputMode={decimals ? 'decimal' : 'numeric'}
            autoComplete="off"
            className={cx('input', className)}
            value={value ?? ''}
            onChange={(e) => {
                let v = e.target.value.replace(',', '.');
                v = decimals ? v.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1') : v.replace(/[^0-9]/g, '');
                onChange(v);
            }}
            {...props}
        />
    );
}

export function Segmented({ options, value, onChange, label, size = 'md', className }) {
    return (
        <div role="radiogroup" aria-label={label} className={cx('flex rounded-[10px] bg-surface-2 p-0.5', className)}>
            {options.map((o) => {
                const active = o.value === value;
                return (
                    <button
                        key={o.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => onChange(o.value)}
                        className={cx(
                            'flex flex-1 items-center justify-center gap-1.5 rounded-[8px] px-2 font-medium transition duration-200',
                            size === 'sm' ? 'h-8 text-xs' : size === 'tabs' ? 'h-12 flex-col gap-0.5 text-[11px] sm:h-9 sm:flex-row sm:gap-1.5 sm:text-sm' : 'h-9 text-sm',
                            active ? 'bg-seg-active font-semibold text-fg shadow-[0_3px_8px_rgb(0_0_0/0.12),0_3px_1px_rgb(0_0_0/0.04)]' : 'text-muted hover:text-fg'
                        )}
                    >
                        {o.icon}
                        {o.label}
                    </button>
                );
            })}
        </div>
    );
}

export function ProgressBar({ value, max, color = 'var(--primary)', label, className }) {
    const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
    const over = max > 0 && value > max * 1.1;
    return (
        <div
            className={cx('h-2 w-full overflow-hidden rounded-full bg-surface-2', className)}
            role="progressbar"
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={Math.round(max)}
            aria-valuenow={Math.round(value)}
        >
            <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: over ? 'var(--bad)' : color }} />
        </div>
    );
}

export function Badge({ tone = 'neutral', children, className }) {
    const tones = {
        neutral: 'bg-surface-2 text-muted',
        good: 'bg-good-soft text-good',
        warn: 'bg-warn-soft text-warn',
        bad: 'bg-bad-soft text-bad',
        primary: 'bg-primary-soft text-primary'
    };
    return <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium', tones[tone], className)}>{children}</span>;
}

export function Alert({ tone = 'info', title, children, className }) {
    const map = {
        info: { cls: 'bg-surface-2 text-fg', Icon: Info, ic: 'text-muted' },
        good: { cls: 'bg-good-soft text-fg', Icon: CircleCheck, ic: 'text-good' },
        warn: { cls: 'bg-warn-soft text-fg', Icon: TriangleAlert, ic: 'text-warn' },
        bad: { cls: 'bg-bad-soft text-fg', Icon: CircleAlert, ic: 'text-bad' }
    };
    const { cls, Icon, ic } = map[tone];
    return (
        <div className={cx('flex gap-3 rounded-2xl p-3.5 text-sm', cls, className)} role={tone === 'bad' ? 'alert' : undefined}>
            <Icon className={cx('mt-0.5 h-4 w-4 shrink-0', ic)} aria-hidden />
            <div className="min-w-0">
                {title && <p className="font-semibold">{title}</p>}
                {children && <div className={cx(title && 'mt-0.5', 'text-muted [&_strong]:text-fg')}>{children}</div>}
            </div>
        </div>
    );
}

export function EmptyState({ icon: Icon, title, children, action }) {
    return (
        <div className="flex flex-col items-center px-4 py-8 text-center">
            {Icon && (
                <div className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-surface-2 text-muted">
                    <Icon className="h-6 w-6" aria-hidden />
                </div>
            )}
            <p className="font-semibold">{title}</p>
            {children && <p className="mt-1 max-w-xs text-sm text-muted">{children}</p>}
            {action && <div className="mt-4">{action}</div>}
        </div>
    );
}

/**
 * Hoja modal accesible: en móvil sube desde abajo; en escritorio es un diálogo centrado.
 * Cierra con Escape o tocando el fondo; mantiene el foco dentro.
 */
export function Sheet({ open, onClose, title, children, footer, size = 'md' }) {
    const ref = useRef(null);
    const titleId = useId();
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;

    useEffect(() => {
        if (!open) return;
        const prevFocus = document.activeElement;
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        openSheets++;
        setBackgroundInert(true);
        const node = ref.current;
        const focusable = () => node?.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])') ?? [];
        // Enfoca el primer campo, o el diálogo si no hay campos
        const firstInput = node?.querySelector('[data-autofocus]') ?? node;
        firstInput?.focus({ preventScroll: true });
        const onKey = (e) => {
            // Solo la hoja superior responde (p. ej. una confirmación encima de otra hoja)
            const dialogs = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
            if (dialogs[dialogs.length - 1] !== node) return;
            if (e.key === 'Escape') {
                e.stopPropagation();
                onCloseRef.current?.();
            } else if (e.key === 'Tab') {
                const els = [...focusable()];
                if (!els.length) return;
                if (!node.contains(document.activeElement)) {
                    e.preventDefault();
                    els[0].focus();
                    return;
                }
                const first = els[0];
                const last = els[els.length - 1];
                if (e.shiftKey && document.activeElement === first) {
                    e.preventDefault();
                    last.focus();
                } else if (!e.shiftKey && document.activeElement === last) {
                    e.preventDefault();
                    first.focus();
                }
            }
        };
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('keydown', onKey);
            openSheets--;
            if (openSheets === 0) setBackgroundInert(false);
            document.body.style.overflow = openSheets ? 'hidden' : prevOverflow;
            if (prevFocus instanceof HTMLElement) prevFocus.focus({ preventScroll: true });
        };
    }, [open]);

    if (!open || typeof document === 'undefined') return null;
    const width = { sm: 'sm:max-w-md', md: 'sm:max-w-lg', lg: 'sm:max-w-2xl' }[size];
    return createPortal(
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
            <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={() => onCloseRef.current?.()} aria-hidden />
            <div
                ref={ref}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                tabIndex={-1}
                className={cx(
                    'animate-sheet relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[28px] bg-surface shadow-2xl outline-none sm:rounded-[28px]',
                    width
                )}
            >
                <div className="mx-auto mt-2 h-[5px] w-9 shrink-0 rounded-full bg-border sm:hidden" aria-hidden />
                <div className="grid grid-cols-[2.25rem_1fr_2.25rem] items-center gap-2 px-4 pb-2 pt-2 sm:pt-4">
                    <span aria-hidden />
                    <h2 id={titleId} className="truncate text-center text-[17px] font-semibold tracking-tight">
                        {title}
                    </h2>
                    <button
                        type="button"
                        onClick={() => onCloseRef.current?.()}
                        aria-label="Cerrar"
                        className="grid h-[30px] w-[30px] place-items-center justify-self-end rounded-full bg-surface-2 text-muted transition hover:text-fg active:scale-95"
                    >
                        <X className="h-4 w-4" strokeWidth={2.6} />
                    </button>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">{children}</div>
                {footer && <div className="safe-bottom border-t border-border/70 p-3">{footer}</div>}
            </div>
        </div>,
        document.body
    );
}

// ——— Confirmación ———
const ConfirmCtx = createContext(null);

export function ConfirmProvider({ children }) {
    const [req, setReq] = useState(null);
    const confirm = useCallback((opts) => new Promise((resolve) => setReq({ ...opts, resolve })), []);
    const close = (v) => {
        req?.resolve(v);
        setReq(null);
    };
    return (
        <ConfirmCtx.Provider value={confirm}>
            {children}
            <Sheet
                open={Boolean(req)}
                onClose={() => close(false)}
                title={req?.title ?? '¿Seguro?'}
                size="sm"
                footer={
                    <div className="flex gap-2">
                        <Button variant="outline" className="flex-1" onClick={() => close(false)}>
                            Cancelar
                        </Button>
                        <Button variant={req?.danger ? 'danger' : 'primary'} className="flex-1" onClick={() => close(true)} data-autofocus>
                            {req?.confirmLabel ?? 'Aceptar'}
                        </Button>
                    </div>
                }
            >
                <p className="text-sm text-muted">{req?.message}</p>
            </Sheet>
        </ConfirmCtx.Provider>
    );
}

export function useConfirm() {
    return useContext(ConfirmCtx);
}

// ——— Avisos (toasts) ———
const ToastCtx = createContext(null);

export function ToastProvider({ children }) {
    const [toasts, setToasts] = useState([]);
    const push = useCallback((message, tone = 'good', action) => {
        const id = Math.random().toString(36).slice(2);
        setToasts((t) => [...t.slice(-2), { id, message, tone, action }]);
        setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), action ? 6000 : 3500);
    }, []);
    return (
        <ToastCtx.Provider value={push}>
            {children}
            <div className="pointer-events-none fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-[60] flex flex-col items-center gap-2 px-4" aria-live="polite">
                {toasts.map((t) => (
                    <div
                        key={t.id}
                        className={cx(
                            'animate-sheet pointer-events-auto flex max-w-md items-center gap-3 rounded-full px-5 py-3 text-sm font-medium shadow-[0_8px_30px_rgb(0_0_0/0.18)]',
                            t.tone === 'bad' ? 'bg-bad text-white dark:text-black' : 'glass text-fg ring-1 ring-border/60'
                        )}
                    >
                        {t.tone === 'bad' ? <CircleAlert className="h-4 w-4 shrink-0" aria-hidden /> : <CircleCheck className="h-4 w-4 shrink-0" aria-hidden />}
                        <span>{t.message}</span>
                        {t.action && (
                            <button
                                type="button"
                                className="ml-2 font-bold underline underline-offset-2"
                                onClick={() => {
                                    t.action.onClick();
                                    setToasts((all) => all.filter((x) => x.id !== t.id));
                                }}
                            >
                                {t.action.label}
                            </button>
                        )}
                    </div>
                ))}
            </div>
        </ToastCtx.Provider>
    );
}

export function useToast() {
    return useContext(ToastCtx);
}

export function fmt(n, decimals = 0) {
    if (n == null || !Number.isFinite(n)) return '–';
    return n.toLocaleString('es-ES', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}
