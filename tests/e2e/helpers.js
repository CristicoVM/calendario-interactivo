import { expect } from '@playwright/test';

export async function completeOnboarding(page, { weight = '70' } = {}) {
    await page.goto('/');
    await page.getByRole('button', { name: 'Crear mi perfil' }).click();
    await page.getByLabel('Nombre (opcional)').fill('Alex');
    await page.getByRole('radio', { name: 'Hombre' }).click();
    await page.getByLabel('Fecha de nacimiento').fill('1990-06-15');
    await page.getByLabel('Altura (cm)').fill('180');
    await page.getByLabel('Peso (kg)').fill(weight);
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByRole('radio', { name: /Moderado/ }).click();
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByRole('radio', { name: 'Mantener peso' }).click();
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByRole('button', { name: 'Empezar' }).click();
    await expect(page.getByRole('heading', { name: 'Hola, Alex' })).toBeVisible();
}

export async function loadDemo(page) {
    await page.goto('/');
    await page.getByRole('button', { name: 'Explorar con datos de ejemplo' }).click();
    await expect(page.getByRole('heading', { name: 'Hola, Demo' })).toBeVisible();
}

export async function mockAI(page, { food, training, foodStatus = 200 } = {}) {
    await page.route('**/api/ai/status', (r) => r.fulfill({ json: { configured: true, model: 'claude-opus-5-5' } }));
    if (food !== undefined) await page.route('**/api/ai/food', (r) => r.fulfill({ status: foodStatus, json: food }));
    if (training !== undefined) await page.route('**/api/ai/training', (r) => r.fulfill({ json: training }));
}

/** Navega usando la barra inferior (móvil) o lateral (escritorio). */
export async function nav(page, label) {
    await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: label, exact: true }).click();
}

export function storedState(page) {
    return page.evaluate(() => JSON.parse(localStorage.getItem('nutrifit-data-v1')));
}
