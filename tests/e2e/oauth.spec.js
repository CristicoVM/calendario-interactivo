import { expect, test } from '@playwright/test';
import { completeOnboarding } from './helpers.js';

const uniqueEmail = (info) => `oauth-${info.project.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.com`;

/** El proveedor falso inicia sesión con el email indicado. */
async function asProviderUser(page, email, extra = {}) {
    const cookies = Object.entries({ mock_email: email, ...extra }).map(([name, value]) => ({ name, value: String(value), domain: 'localhost', path: '/' }));
    await page.context().addCookies(cookies);
}

test('crear cuenta con Google desde Ajustes, sin contraseña, y conservar los datos del dispositivo', async ({ page }, info) => {
    const email = uniqueEmail(info);
    await completeOnboarding(page);
    await asProviderUser(page, email);
    await page.goto('/ajustes');
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await expect(page.getByRole('link', { name: 'Continuar con GitHub' })).toBeVisible();
    await page.getByRole('link', { name: 'Continuar con Google' }).click();

    await expect(page.getByText('Cuenta creada. Tus datos ya se sincronizan.')).toBeVisible();
    await expect(page).not.toHaveURL(/auth=/);
    await expect(page.getByRole('heading', { name: 'Hola, Alex' })).toBeVisible();
    await page.goto('/ajustes');
    await expect(page.getByTestId('account-email')).toHaveText(email);
    await expect(page.getByTestId('account-providers')).toHaveText('Conectada con Google');
    await expect(page.getByTestId('sync-status')).toContainText('Última sincronización');

    // Sin contraseña: se puede crear una para entrar también con el email
    await page.getByRole('button', { name: 'Crear contraseña' }).click();
    await page.getByLabel('Nueva contraseña').fill('contraseña-nueva');
    await page.getByRole('button', { name: 'Guardar contraseña' }).click();
    await expect(page.getByText('Contraseña creada')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cambiar contraseña' })).toBeVisible();
});

test('entrar con GitHub vincula la cuenta existente con el mismo email y recupera los datos', async ({ page, browser }, info) => {
    const email = uniqueEmail(info);
    await completeOnboarding(page);
    await page.goto('/ajustes');
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Contraseña', { exact: true }).fill('contraseña-de-prueba');
    await page.getByRole('button', { name: 'Crear cuenta y sincronizar' }).click();
    await expect(page.getByTestId('sync-status')).toContainText('Última sincronización');

    const ctx = await browser.newContext({ ...info.project.use, baseURL: info.project.use.baseURL ?? 'http://localhost:3100' });
    const b = await ctx.newPage();
    await asProviderUser(b, email);
    await b.goto('/');
    await b.getByRole('button', { name: 'Ya tengo cuenta' }).click();
    await b.getByRole('link', { name: 'Continuar con GitHub' }).click();
    await expect(b.getByRole('heading', { name: 'Hola, Alex' })).toBeVisible({ timeout: 15_000 });
    await b.goto('/ajustes');
    await expect(b.getByTestId('account-email')).toHaveText(email);
    await expect(b.getByTestId('account-providers')).toHaveText('Conectada con GitHub');
    await ctx.close();
});

test('un email sin verificar o un inicio cancelado muestran el motivo', async ({ page }, info) => {
    await asProviderUser(page, uniqueEmail(info), { mock_verified: 0 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Ya tengo cuenta' }).click();
    await page.getByRole('link', { name: 'Continuar con Google' }).click();
    await expect(page.getByText(/no tiene un email verificado/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ya tengo cuenta' })).toBeVisible();

    // El usuario cancela en la pantalla del proveedor
    await asProviderUser(page, uniqueEmail(info), { mock_deny: 1 });
    await page.getByRole('button', { name: 'Ya tengo cuenta' }).click();
    await page.getByRole('link', { name: 'Continuar con GitHub' }).click();
    await expect(page.getByText('Has cancelado el inicio de sesión con GitHub.')).toBeVisible();

    // Proveedor desconocido
    await page.goto('/api/auth/oauth/myspace');
    await expect(page.getByText('Proveedor de inicio de sesión desconocido.')).toBeVisible();
});
