import { test, expect } from '@playwright/test';
import { completeOnboarding, loadDemo, nav, storedState } from './helpers.js';

test('registrar peso actualiza los objetivos y el gráfico', async ({ page }) => {
    await completeOnboarding(page);
    await nav(page, 'Progreso');
    await page.getByRole('button', { name: 'Registrar' }).click();
    const d = new Date();
    d.setDate(d.getDate() - 7);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    await page.getByLabel('Fecha').fill(iso);
    await page.getByLabel('Peso (kg)').fill('72');
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByRole('img', { name: 'Evolución del peso' })).toBeVisible();
    await expect(page.getByText('-2,0 kg').first()).toBeVisible();

    await page.getByRole('button', { name: 'Registrar' }).click();
    await page.getByLabel('Peso (kg)').fill('80');
    await page.getByRole('button', { name: 'Guardar' }).click();
    // Con 80 kg: TMB 1750 × 1,55 = 2712,5 → 2710 kcal
    await nav(page, 'Hoy');
    await expect(page.getByTestId('kcal-remaining')).toHaveText('2710');
    expect((await storedState(page)).weights).toHaveLength(2);
});

test('nutrición: gráfico diario y medias con datos de ejemplo', async ({ page }) => {
    await loadDemo(page);
    await page.goto('/progreso?tab=nutricion');
    await expect(page.getByRole('img', { name: 'Calorías consumidas por día' })).toBeVisible();
    await expect(page.getByText('Medias por día registrado')).toBeVisible();
    await page.getByRole('radio', { name: '30 días' }).click();
    await expect(page.getByText(/Días registrados: \d+\/30/)).toBeVisible();
});

test('calendario: detalle del día y navegación', async ({ page }) => {
    await loadDemo(page);
    await nav(page, 'Calendario');
    await expect(page.getByTestId('day-detail')).toContainText('kcal');
    const dayButtons = page.getByRole('gridcell').getByRole('button');
    await dayButtons.first().click();
    await expect(page.getByTestId('day-detail')).toBeVisible();
    await page.getByRole('button', { name: 'Mes anterior' }).click();
    await page.getByRole('button', { name: 'Mes siguiente' }).click();
    // Seleccionar ayer y abrir sus comidas
    const d = new Date();
    d.setDate(d.getDate() - 1);
    if (d.getDate() !== new Date().getDate() - 1) await page.getByRole('button', { name: 'Mes anterior' }).click();
    await page.getByRole('gridcell').getByRole('button', { name: new RegExp(`, ${d.getDate()} de `) }).click();
    await page.getByRole('button', { name: 'Ver comidas' }).click();
    await expect(page).toHaveURL(/\/comidas$/);
    await expect(page.getByTestId('current-date')).toHaveText('Ayer');
});

test('copia de seguridad: exportar, borrar y restaurar', async ({ page }) => {
    await loadDemo(page);
    const before = await storedState(page);
    await page.goto('/ajustes');
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar copia' }).click()]);
    const path = await download.path();

    await page.getByRole('button', { name: 'Borrar todo' }).click();
    await page.getByRole('button', { name: 'Borrar todo' }).last().click();
    await expect(page.getByRole('button', { name: 'Crear mi perfil' })).toBeVisible();

    await page.getByRole('button', { name: 'Explorar con datos de ejemplo' }).click();
    await page.goto('/ajustes');
    await page.getByTestId('import-input').setInputFiles(path);
    await page.getByRole('button', { name: 'Restaurar', exact: true }).click();
    await expect(page.getByText('Datos restaurados')).toBeVisible();
    const after = await storedState(page);
    expect(after.meals.map((m) => m.id)).toEqual(before.meals.map((m) => m.id));

    await page.getByTestId('import-input').setInputFiles({ name: 'malo.json', mimeType: 'application/json', buffer: Buffer.from('{no es json') });
    await expect(page.getByText('El archivo no es una copia de seguridad válida.')).toBeVisible();
});

test('objetivos personalizados', async ({ page }) => {
    await completeOnboarding(page);
    await page.goto('/ajustes');
    await page.getByRole('button', { name: 'Personalizar' }).click();
    await page.getByLabel('Calorías (kcal)').fill('500');
    await expect(page.getByText('Las calorías deben estar entre 800 y 8000.')).toBeVisible();
    await page.getByLabel('Calorías (kcal)').fill('2200');
    await page.getByRole('button', { name: 'Guardar' }).click();
    await nav(page, 'Hoy');
    await expect(page.getByTestId('kcal-remaining')).toHaveText('2200');
});
