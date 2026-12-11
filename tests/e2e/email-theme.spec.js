import { expect, test } from '@playwright/test';
import { completeOnboarding } from './helpers.js';

const PASSWORD = 'contraseña-de-prueba';
const uniqueEmail = (info) => `mail-${info.project.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.com`;

async function register(page, email) {
    await page.goto('/ajustes');
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Crear cuenta y sincronizar' }).click();
    await expect(page.getByTestId('account-email')).toHaveText(email);
}

/** Último enlace recibido por `to` en el Resend falso. */
async function lastLink(request, to, kind) {
    let link = null;
    await expect
        .poll(async () => {
            const mails = await (await request.get(`http://localhost:3101/resend/outbox?to=${encodeURIComponent(to)}`)).json();
            const mail = mails.filter((m) => m.text.includes(`#${kind}=`)).at(-1);
            link = mail?.text.match(/https?:\/\/\S+#\w+=[\w-]+/)?.[0] ?? null;
            return link;
        })
        .not.toBeNull();
    return new URL(link).hash; // mismo servidor de pruebas
}

test('al crear la cuenta llega un correo para confirmarla', async ({ page, request }, info) => {
    const email = uniqueEmail(info);
    await completeOnboarding(page);
    await register(page, email);
    await expect(page.getByText('Confirma tu correo')).toBeVisible();
    const hash = await lastLink(request, email, 'verify');
    await page.goto(`/${hash}`);
    await expect(page.getByText('Correo confirmado. ¡Gracias!')).toBeVisible();
    await expect(page).not.toHaveURL(/#verify/);
    await page.goto('/ajustes');
    await expect(page.getByTestId('email-verified')).toBeVisible();
    await expect(page.getByText('Confirma tu correo')).toBeHidden();
});

test('recuperar la contraseña por correo desde otro dispositivo', async ({ page, browser, request }, info) => {
    const email = uniqueEmail(info);
    await completeOnboarding(page);
    await register(page, email);

    const ctx = await browser.newContext({ ...info.project.use, baseURL: info.project.use.baseURL ?? 'http://localhost:3100' });
    const b = await ctx.newPage();
    await b.goto('/');
    await b.getByRole('button', { name: 'Ya tengo cuenta' }).click();
    await b.getByRole('button', { name: '¿Olvidaste tu contraseña?' }).click();
    await b.getByLabel('Email').fill(email);
    await b.getByRole('button', { name: 'Enviar enlace' }).click();
    await expect(b.getByTestId('forgot-sent')).toContainText('Revisa tu correo');
    await b.getByRole('button', { name: 'Cerrar' }).click();

    const hash = await lastLink(request, email, 'reset');
    await b.goto(`/${hash}`);
    const sheet = b.getByRole('dialog', { name: 'Nueva contraseña' });
    await sheet.getByLabel('Nueva contraseña').fill('otra-clave-segura');
    await sheet.getByLabel('Repite la contraseña').fill('otra-clave-distinta');
    await sheet.getByRole('button', { name: 'Guardar contraseña' }).click();
    await expect(sheet.getByText('Las dos contraseñas no coinciden.')).toBeVisible();
    await sheet.getByLabel('Repite la contraseña').fill('otra-clave-segura');
    await sheet.getByRole('button', { name: 'Guardar contraseña' }).click();
    await expect(b.getByText('Contraseña cambiada. Sesión iniciada.')).toBeVisible();
    // Se recuperan los datos de la cuenta
    await expect(b.getByRole('heading', { name: 'Hola, Alex' })).toBeVisible({ timeout: 15_000 });

    // El enlace solo sirve una vez
    await b.goto(`/${hash}`);
    await sheet.getByLabel('Nueva contraseña').fill('tercera-clave-123');
    await sheet.getByLabel('Repite la contraseña').fill('tercera-clave-123');
    await sheet.getByRole('button', { name: 'Guardar contraseña' }).click();
    await expect(sheet.getByText(/no es válido o ha caducado/)).toBeVisible();
    await ctx.close();
});

test('tema claro, oscuro o automático', async ({ page }) => {
    await completeOnboarding(page);
    await page.goto('/ajustes');
    const html = page.locator('html');
    await page.getByRole('radio', { name: 'Oscuro' }).click();
    await expect(html).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(0, 0, 0)');
    await page.reload();
    await expect(html).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByRole('radio', { name: 'Oscuro' })).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('radio', { name: 'Claro' }).click();
    await expect(html).toHaveAttribute('data-theme', 'light');
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(242, 242, 247)');
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.getByRole('radio', { name: 'Automático' }).click();
    await expect(html).toHaveAttribute('data-theme', 'dark');
});
