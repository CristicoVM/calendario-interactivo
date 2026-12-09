import { expect, test } from '@playwright/test';
import { completeOnboarding, loadDemo, storedState } from './helpers.js';

const num = (s) => Number(s.replace(/\D/g, ''));

test('mide el gasto real con los datos de ejemplo y ajusta los objetivos', async ({ page }) => {
    await loadDemo(page);
    // Aviso en Hoy: la fórmula no coincide con el gasto medido
    const nudge = page.getByTestId('adaptive-nudge');
    await expect(nudge).toContainText('Hemos medido tu gasto real');
    await nudge.click();

    const card = page.getByTestId('adaptive-card');
    await expect(card).toContainText('Confianza alta');
    const observed = num(await page.getByTestId('adaptive-observed').innerText());
    expect(observed).toBeGreaterThan(2200);
    expect(observed).toBeLessThan(3000);

    await card.getByRole('button', { name: 'Ajustar mis objetivos a mi gasto real' }).click();
    const sheet = page.getByRole('dialog', { name: 'Ajustar a tu gasto real' });
    await expect(sheet.getByRole('row', { name: /Calorías/ })).toBeVisible();
    await sheet.getByRole('button', { name: 'Aplicar' }).click();
    await expect(page.getByText('Objetivos ajustados a tu gasto real').first()).toBeVisible();
    await expect(card).toContainText('Tus objetivos usan el gasto medido');
    await expect(card.getByRole('button', { name: 'Ajustar mis objetivos a mi gasto real' })).toBeHidden();

    const s = await storedState(page);
    expect(s.settings.adaptive.tdee).toBe(observed);
    // Objetivo para perder 0,5 kg/semana: gasto medido − 550 kcal
    expect(s.settings.customTargets.calories).toBe(Math.round((observed - 550) / 10) * 10);

    await page.goto('/');
    await expect(page.getByTestId('adaptive-nudge')).toBeHidden();
});

test('sin datos suficientes explica qué falta', async ({ page }) => {
    await completeOnboarding(page);
    await page.goto('/progreso?tab=peso');
    const card = page.getByTestId('adaptive-card');
    await expect(card).toContainText('Necesitamos');
    await expect(page.getByTestId('adaptive-days')).toHaveText('0/10');
});

test('Cierra tu día sugiere alimentos que encajan y los añade con un toque', async ({ page }) => {
    await loadDemo(page);
    const card = page.getByTestId('close-day');
    await expect(card).toContainText('Te faltan');
    const items = card.getByRole('listitem');
    await expect(items).toHaveCount(3);
    const before = num(await page.getByTestId('kcal-consumed').innerText());
    const first = card.getByRole('button', { name: /^Añadir / }).first();
    const label = await first.getAttribute('aria-label');
    await first.click();
    await expect(page.getByText('Deshacer').last()).toBeVisible();
    const after = num(await page.getByTestId('kcal-consumed').innerText());
    expect(after).toBeGreaterThan(before);
    const name = label.replace(/^Añadir /, '').replace(/ a (desayuno|almuerzo|cena|snacks)$/i, '');
    expect((await storedState(page)).meals.some((m) => m.name === name)).toBe(true);
});

test('Cierra tu día no aparece si aún no se ha registrado nada', async ({ page }) => {
    await completeOnboarding(page);
    await expect(page.getByTestId('close-day')).toBeHidden();
});
