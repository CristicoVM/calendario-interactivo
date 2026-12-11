'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen, CalendarDays, Dumbbell, House, Settings, TrendingUp, Utensils } from 'lucide-react';
import { useAppState } from '../lib/store.js';
import { useSyncStatus } from '../lib/sync-client.js';
import { SyncBadge } from './account/account-card.jsx';
import { AppProvider } from './app-context.jsx';
import { ConfirmProvider, ToastProvider, cx } from './ui.jsx';
import { Onboarding } from './onboarding.jsx';
import { OAuthReturnNotice } from './account/social-buttons.jsx';
import { WaterReminderRunner } from './water-reminder.jsx';

const NAV = [
    { href: '/', label: 'Hoy', icon: House },
    { href: '/comidas', label: 'Comidas', icon: Utensils },
    { href: '/entrenos', label: 'Entrenos', icon: Dumbbell },
    { href: '/progreso', label: 'Progreso', icon: TrendingUp },
    { href: '/calendario', label: 'Calendario', icon: CalendarDays }
];

function isActive(pathname, href, exact = false) {
    if (href === '/') return pathname === '/';
    // En el móvil, la biblioteca de ejercicios cuelga de Entrenos
    if (!exact && href === '/entrenos' && pathname.startsWith('/ejercicios')) return true;
    return pathname.startsWith(href);
}

function Shell({ children }) {
    const state = useAppState();
    const pathname = usePathname();

    if (state === null) {
        return (
            <div className="grid min-h-dvh place-items-center" aria-busy="true">
                <div
                    className="h-10 w-10 animate-spin rounded-full border-4 border-surface-2 border-t-primary"
                    aria-label="Cargando"
                />
            </div>
        );
    }
    if (!state.profile) return <Onboarding />;

    return (
        <div className="min-h-dvh md:flex">
            <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-border bg-surface p-4 md:flex">
                <Link href="/" className="mb-6 flex items-center gap-2 px-2 text-lg font-bold no-underline">
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary text-primary-fg">
                        <Utensils className="h-5 w-5" aria-hidden />
                    </span>
                    NutriFit
                </Link>
                <nav className="flex flex-1 flex-col gap-1" aria-label="Principal">
                    {[...NAV.slice(0, 3), { href: '/ejercicios', label: 'Ejercicios', icon: BookOpen }, ...NAV.slice(3), { href: '/ajustes', label: 'Ajustes', icon: Settings }].map(
                        ({ href, label, icon: Icon }) => (
                            <Link
                                key={href}
                                href={href}
                                aria-current={isActive(pathname, href, true) ? 'page' : undefined}
                                className={cx(
                                    'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                                    isActive(pathname, href, true)
                                        ? 'bg-primary-soft text-primary'
                                        : 'text-muted hover:bg-surface-2 hover:text-fg'
                                )}
                            >
                                <Icon className="h-5 w-5" aria-hidden />
                                {label}
                            </Link>
                        )
                    )}
                </nav>
                <SidebarSyncNote />
            </aside>

            <div className="min-w-0 flex-1">
                <main className="mx-auto w-full max-w-3xl px-4 pb-28 pt-4 md:px-8 md:pb-12 md:pt-8">{children}</main>
            </div>

            <nav
                aria-label="Principal"
                className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 backdrop-blur md:hidden"
            >
                <ul className="mx-auto grid max-w-lg grid-cols-5">
                    {NAV.map(({ href, label, icon: Icon }) => {
                        const active = isActive(pathname, href);
                        return (
                            <li key={href}>
                                <Link
                                    href={href}
                                    aria-current={active ? 'page' : undefined}
                                    className={cx(
                                        'flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium',
                                        active ? 'text-primary' : 'text-muted'
                                    )}
                                >
                                    <Icon className="h-6 w-6" strokeWidth={active ? 2.4 : 1.8} aria-hidden />
                                    {label}
                                </Link>
                            </li>
                        );
                    })}
                </ul>
            </nav>
        </div>
    );
}

export function AppShell({ children }) {
    return (
        <ToastProvider>
            <ConfirmProvider>
                <AppProvider>
                    <div id="app-root">
                        <Shell>{children}</Shell>
                    </div>
                    <OAuthReturnNotice />
                    <WaterReminderRunner />
                </AppProvider>
            </ConfirmProvider>
        </ToastProvider>
    );
}

/** Cabecera de página con título y acción opcional (p. ej. ajustes en móvil). */
export function PageHeader({ title, subtitle, action, hideSettings = false }) {
    return (
        <header className="mb-4 flex items-start justify-between gap-3">
            <div className="min-w-0">
                <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
                {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
            </div>
            <div className="flex shrink-0 items-center gap-1">
                {action}
                {!hideSettings && (
                    <Link
                        href="/ajustes"
                        aria-label="Ajustes"
                        className="grid h-10 w-10 place-items-center rounded-xl text-muted hover:bg-surface-2 md:hidden"
                    >
                        <Settings className="h-5 w-5" aria-hidden />
                    </Link>
                )}
            </div>
        </header>
    );
}

function SidebarSyncNote() {
    const sync = useSyncStatus();
    if (!sync.user) return <p className="px-3 text-xs text-muted">Tus datos se guardan en este dispositivo. Crea una cuenta en Ajustes para sincronizarlos.</p>;
    return (
        <div className="grid gap-1 px-3 text-xs text-muted">
            <span className="truncate">{sync.user.email}</span>
            <span>
                <SyncBadge sync={sync} />
            </span>
        </div>
    );
}
