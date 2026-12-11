import '../styles/globals.css';
import { AppShell } from '../components/app-shell.jsx';
import { THEME_BOOT } from '../lib/theme-boot.js';

export const metadata = {
    title: { template: '%s · NutriFit', default: 'NutriFit · Nutrición y entrenamiento' },
    description: 'Registra tus comidas con reconocimiento por foto, tus entrenamientos y tu progreso.',
    manifest: '/manifest.webmanifest',
    icons: { icon: '/favicon.svg', apple: '/icon-192.png' },
    appleWebApp: { capable: true, title: 'NutriFit', statusBarStyle: 'default' }
};

export const viewport = {
    width: 'device-width',
    initialScale: 1,
    viewportFit: 'cover',
    // La app tiene su propio modo oscuro: Chrome no debe oscurecerla por su cuenta
    colorScheme: 'light dark',
    themeColor: [
        { media: '(prefers-color-scheme: light)', color: '#f2f2f7' },
        { media: '(prefers-color-scheme: dark)', color: '#000000' }
    ]
};

export default function RootLayout({ children }) {
    return (
        <html lang="es" suppressHydrationWarning>
            <head>
                <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
            </head>
            <body>
                <AppShell>{children}</AppShell>
            </body>
        </html>
    );
}
