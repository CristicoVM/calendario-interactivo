import { defineConfig, devices } from '@playwright/test';

const PORT = 3100;

export default defineConfig({
    testDir: 'tests/e2e',
    globalSetup: './tests/e2e/global-setup.mjs',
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
    webServer: [
        {
            // Servidor falso de Open Food Facts (la base real no se consulta en las pruebas)
            command: 'node tests/e2e/mock-off.mjs',
            url: 'http://localhost:3101/',
            reuseExistingServer: true
        },
        {
            command: `npx next start -p ${PORT}`,
            url: `http://localhost:${PORT}/api/ai/status`,
            reuseExistingServer: true,
            env: {
                // La IA se prueba con respuestas simuladas: sin clave real en el entorno de pruebas
                ANTHROPIC_API_KEY: '',
                ANTHROPIC_AUTH_TOKEN: '',
                OFF_BASE_URL: 'http://localhost:3101',
                // Inicio de sesión con Google/GitHub contra un proveedor falso
                OAUTH_MOCK_URL: 'http://localhost:3101/oauth',
                GOOGLE_CLIENT_ID: 'test-google',
                GOOGLE_CLIENT_SECRET: 'test-secret',
                GITHUB_CLIENT_ID: 'test-github',
                GITHUB_CLIENT_SECRET: 'test-secret',
                // Correos (recuperar contraseña, confirmar email) contra un Resend falso
                RESEND_API_KEY: 'test-resend',
                RESEND_BASE_URL: 'http://localhost:3101/resend',
                EMAIL_FROM: 'NutriFit <test@example.com>',
                FORGOT_LIMIT_PER_IP: '1000',
                // Cuentas con almacenamiento en archivos (cada prueba usa emails únicos)
                STORAGE_DRIVER: 'file',
                DATA_DIR: '.e2e-data',
                // Todas las pruebas comparten IP: se relajan los límites antiabuso
                REGISTER_LIMIT_PER_HOUR: '1000',
                LOGIN_LIMIT_PER_IP: '1000'
            }
        }
    ]
});
