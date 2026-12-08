import { test, expect } from '@playwright/test';
import { completeOnboarding, storedState } from './helpers.js';

test('valida el perfil, calcula objetivos y persiste tras recargar', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Crear mi perfil' }).click();
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByText('Selecciona una opción.')).toBeVisible();
    await expect(page.getByText('Introduce una altura entre 120 y 230 cm.')).toBeVisible();
    await page.getByLabel('Altura (cm)').fill('400');
    await expect(page.getByText('Introduce una altura entre 120 y 230 cm.')).toBeVisible();
    await page.getByRole('button', { name: 'Atrás' }).click();
    await page.getByRole('button', { name: 'Crear mi perfil' }).click();

    // Hombre, 36 años, 180 cm, 70 kg, moderado, mantener:
    // TMB = 10·70 + 6,25·180 − 5·36 + 5 = 1650; gasto = 1650 × 1,55 = 2557,5 → 2560 kcal
    await page.getByRole('radio', { name: 'Hombre' }).click();
    await page.getByLabel('Fecha de nacimiento').fill('1990-06-15');
    await page.getByLabel('Altura (cm)').fill('180');
    await page.getByLabel('Peso (kg)').fill('70');
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByRole('radio', { name: /Moderado/ }).click();
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByRole('radio', { name: 'Mantener peso' }).click();
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByText('2560')).toBeVisible();
    await expect(page.getByText('1650 kcal')).toBeVisible();
    await expect(page.getByText('112 g')).toBeVisible(); // proteína 1,6 g/kg
    await page.getByRole('button', { name: 'Empezar' }).click();

    await expect(page.getByTestId('kcal-remaining')).toHaveText('2560');
    await page.reload();
    await expect(page.getByTestId('kcal-remaining')).toHaveText('2560');
    const s = await storedState(page);
    expect(s.profile.heightCm).toBe(180);
    expect(s.weights).toHaveLength(1);
});

test('los datos de ejemplo cargan el historial', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Explorar con datos de ejemplo' }).click();
    await expect(page.getByRole('heading', { name: 'Hola, Demo' })).toBeVisible();
    const s = await storedState(page);
    expect(s.workouts.length).toBeGreaterThan(10);
    expect(s.meals.length).toBeGreaterThan(80);
});

test('el perfil se puede editar y recalcula los objetivos', async ({ page }) => {
    await completeOnboarding(page);
    await page.goto('/ajustes');
    await page.getByRole('button', { name: 'Editar' }).click();
    await page.getByRole('radio', { name: 'Ganar músculo' }).click();
    await page.getByRole('button', { name: 'Guardar' }).click();
    // 2557,5 + 275 (0,25 kg/sem) = 2832,5 → 2830
    await expect(page.getByText('2830')).toBeVisible();
});
