import { expect, test } from '@playwright/test';
import { completeOnboarding, nav, storedState } from './helpers.js';

const PASSWORD = 'contraseña-de-prueba';
const uniqueEmail = (info) => `e2e-${info.project.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.com`;

async function addFood(page, query, resultName) {
    await page.getByRole('button', { name: 'Buscar alimento' }).click();
    await page.getByLabel('Buscar alimento').fill(query);
    await page.getByRole('button', { name: resultName }).first().click();
    await page.getByRole('button', { name: 'Añadir', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Añadir alimento' })).toBeHidden();
}

async function register(page, email) {
    await page.goto('/ajustes');
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Crear cuenta y sincronizar' }).click();
    await expect(page.getByTestId('account-email')).toHaveText(email);
    await expect(page.getByTestId('sync-status')).toContainText('Última sincronización');
}

/** Un segundo "dispositivo": otro contexto de navegador con su propio almacenamiento. */
async function secondDevice(browser, info) {
    const ctx = await browser.newContext({ ...info.project.use, baseURL: info.project.use.baseURL ?? 'http://localhost:3100' });
    return { ctx, page: await ctx.newPage() };
}

async function loginFromWelcome(page, email) {
    await page.goto('/');
    await page.getByRole('button', { name: 'Ya tengo cuenta' }).click();
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
}

const mealNames = async (page) => (await storedState(page)).meals.map((m) => m.name).sort();

test('crear cuenta y recuperar los datos en otro dispositivo; los cambios viajan en ambos sentidos', async ({ page, browser }, info) => {
    const email = uniqueEmail(info);
    await completeOnboarding(page);
    await addFood(page, 'platano', /^Plátano Frutas/);
    await register(page, email);

    const b = await secondDevice(browser, info);
    await loginFromWelcome(b.page, email);
    await expect(b.page.getByRole('heading', { name: 'Hola, Alex' })).toBeVisible();
    await expect(b.page.getByText('Plátano').first()).toBeVisible();

    // Cambio en B → llega a A al volver a la app
    await addFood(b.page, 'avena', /^Copos de avena/);
    await expect.poll(async () => (await b.page.evaluate(() => JSON.parse(localStorage.getItem('nutrifit-sync-v1')))).rev, { timeout: 10_000 }).toBeGreaterThanOrEqual(2);
    await page.goto('/');
    await expect.poll(() => mealNames(page), { timeout: 10_000 }).toEqual(['Copos de avena', 'Plátano']);
    await b.ctx.close();
});

test('cambios hechos sin conexión en dos dispositivos se combinan sin perder ninguno', async ({ page, browser, context }, info) => {
    const email = uniqueEmail(info);
    await completeOnboarding(page);
    await register(page, email);
    const b = await secondDevice(browser, info);
    await loginFromWelcome(b.page, email);
    await expect(b.page.getByRole('heading', { name: 'Hola, Alex' })).toBeVisible();

    await page.goto('/');
    await context.setOffline(true);
    await addFood(page, 'platano', /^Plátano Frutas/);
    await addFood(b.page, 'avena', /^Copos de avena/);
    await expect.poll(async () => (await b.page.evaluate(() => JSON.parse(localStorage.getItem('nutrifit-sync-v1')))).rev, { timeout: 10_000 }).toBeGreaterThanOrEqual(2);

    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect.poll(() => mealNames(page), { timeout: 15_000 }).toEqual(['Copos de avena', 'Plátano']);
    await b.page.reload();
    await expect.poll(() => mealNames(b.page), { timeout: 15_000 }).toEqual(['Copos de avena', 'Plátano']);
    await b.ctx.close();
});

test('cerrar sesión borrando el dispositivo y volver a entrar restaura los datos', async ({ page }, info) => {
    const email = uniqueEmail(info);
    await completeOnboarding(page);
    await addFood(page, 'platano', /^Plátano Frutas/);
    await register(page, email);

    await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    await page.getByRole('button', { name: 'Cerrar sesión y borrar este dispositivo' }).click();
    await expect(page.getByRole('button', { name: 'Crear mi perfil' })).toBeVisible();

    await page.getByRole('button', { name: 'Ya tengo cuenta' }).click();
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Contraseña', { exact: true }).fill('contraseña-incorrecta');
    await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
    await expect(page.getByText('Email o contraseña incorrectos.')).toBeVisible();
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Hola, Alex' })).toBeVisible();
    await expect.poll(() => mealNames(page)).toEqual(['Plátano']);
});

test('no permite registrar dos veces el mismo email y valida la contraseña', async ({ page, browser }, info) => {
    const email = uniqueEmail(info);
    await completeOnboarding(page);
    await register(page, email);

    const b = await secondDevice(browser, info);
    await completeOnboarding(b.page);
    await b.page.goto('/ajustes');
    await b.page.getByRole('button', { name: 'Crear cuenta' }).click();
    await b.page.getByLabel('Email').fill(email);
    await b.page.getByLabel('Contraseña', { exact: true }).fill('corta');
    await b.page.getByRole('button', { name: 'Crear cuenta y sincronizar' }).click();
    await expect(b.page.getByText('La contraseña debe tener al menos 8 caracteres.').first()).toBeVisible();
    await b.page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD);
    await b.page.getByRole('button', { name: 'Crear cuenta y sincronizar' }).click();
    await expect(b.page.getByText(/Ya existe una cuenta con ese email/)).toBeVisible();
    await b.ctx.close();
});
