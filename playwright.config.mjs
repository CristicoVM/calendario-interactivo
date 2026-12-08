import { defineConfig, devices } from '@playwright/test';

const PORT = 3100;

export default defineConfig({
    testDir: 'tests/e2e',
    timeout: 45_000,
    fullyParallel: true,
    retries: 0,
    reporter: [['list']],
    use: {
        baseURL: `http://localhost:${PORT}`,
        trace: 'off',
        locale: 'es-ES',
        timezoneId: 'Europe/Madrid'
    },
    projects: [
        { name: 'movil', use: { ...devices['Pixel 7'] } },
        { name: 'escritorio', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 860 } } }
    ],
    webServer: {
        command: `npx next start -p ${PORT}`,
        url: `http://localhost:${PORT}/api/ai/status`,
        reuseExistingServer: true,
        // La IA se prueba con respuestas simuladas: sin clave real en el entorno de pruebas
        env: { ANTHROPIC_API_KEY: '', ANTHROPIC_AUTH_TOKEN: '' }
    }
});
