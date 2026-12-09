import { test, expect } from '@playwright/test';
import { completeOnboarding, nav, storedState } from './helpers.js';

test('biblioteca: buscar, ver técnica en 3D y cambiar de variante', async ({ page }) => {
    await completeOnboarding(page);
    await page.goto('/ejercicios');
    await page.getByLabel('Buscar ejercicio').fill('katana');
    await page.getByRole('button', { name: /Extensión katana/ }).click();
    const guide = page.getByTestId('exercise-guide');
    await expect(guide).toContainText('cadera');
    await expect(guide.getByText('Consejos')).toBeVisible();
    await expect(guide.getByTestId('exercise-viewer')).toBeVisible();
    await expect(page).toHaveURL(/ver=extension-katana/);
    // Variantes de la misma familia
    const variants = guide.getByRole('radiogroup', { name: 'Variantes del ejercicio' });
    const other = variants.getByRole('radio').nth(1);
    await other.click();
    await expect(other).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/\/ejercicios$/);
});

test('entreno recomendado: elegir material, ver técnica y empezar', async ({ page }) => {
    await completeOnboarding(page);
    await nav(page, 'Entrenos');
    const card = page.getByTestId('recommend-card');
    await expect(card.getByTestId('recommend-day')).toHaveText('Cuerpo completo');
    await card.getByLabel('Dónde entrenas').selectOption('bodyweight');
    await expect(card.getByText(/Polea|Máquina/)).toHaveCount(0);
    expect((await storedState(page)).settings.trainingPlace).toBe('bodyweight');

    await card.getByRole('radio', { name: 'Pierna' }).click();
    await card.getByRole('button', { name: /ver técnica/ }).first().click();
    await expect(page.getByTestId('exercise-guide')).toBeVisible();
    await page.keyboard.press('Escape');

    const n = await card.locator('ol > li').count();
    await card.getByRole('button', { name: 'Empezar este entreno' }).click();
    await expect(page.getByRole('button', { name: 'Guardar' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Serie 1 completada' })).toHaveCount(n);
    await page.getByRole('button', { name: 'Guardar' }).click();
    const s = await storedState(page);
    expect(s.workouts.at(-1).exercises.length).toBe(n);
});
