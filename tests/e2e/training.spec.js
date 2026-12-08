import { test, expect } from '@playwright/test';
import { completeOnboarding, loadDemo, mockAI, nav, storedState } from './helpers.js';

test('crear, editar, repetir y eliminar un entrenamiento de fuerza', async ({ page }) => {
    await completeOnboarding(page);
    await nav(page, 'Entrenos');
    await page.getByRole('button', { name: 'Registrar entreno' }).click();
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Añade al menos un ejercicio.')).toBeVisible();

    await page.getByLabel('Nombre de la sesión (opcional)').fill('Pierna');
    await page.getByRole('button', { name: 'Añadir ejercicio' }).click();
    await page.getByLabel('Buscar ejercicio').fill('sentadilla');
    await page.getByRole('button', { name: /^Sentadilla Barra/ }).click();
    await page.getByLabel('Peso serie 1 de Sentadilla').fill('100');
    await page.getByLabel('Repeticiones serie 1 de Sentadilla').fill('5');
    await page.getByRole('button', { name: 'Añadir serie' }).click();
    await page.getByRole('button', { name: 'Añadir serie' }).click();
    await page.getByRole('button', { name: 'Serie 3 completada' }).click(); // tercera serie no completada
    await page.getByLabel('Duración (minutos)').fill('60');
    await page.getByLabel(/Esfuerzo percibido/).fill('8');
    // MET 6 (RPE 8) → (6 − 1) × 70 kg × 1 h = 350 kcal
    await expect(page.getByText('350 kcal')).toBeVisible();
    await page.getByRole('button', { name: 'Guardar' }).click();

    const card = page.getByRole('button', { name: 'Abrir Pierna' }).first();
    await expect(card).toContainText('2 series');
    await expect(card).toContainText('1000 kg');

    await card.click();
    await page.getByLabel('Duración (minutos)').fill('45');
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByRole('button', { name: 'Abrir Pierna' }).first()).toContainText('45 min');

    // Repetir en otro día: copia ejercicios y series
    await page.getByRole('button', { name: 'Día anterior' }).click();
    await page.getByRole('button', { name: 'Repetir Pierna en el día seleccionado' }).click();
    await expect(page.getByLabel('Peso serie 1 de Sentadilla')).toHaveValue('100');
    await page.getByRole('button', { name: 'Guardar' }).click();
    let s = await storedState(page);
    expect(s.workouts).toHaveLength(2);
    expect(new Set(s.workouts.map((w) => w.date)).size).toBe(2);

    await page.getByRole('button', { name: 'Abrir Pierna' }).first().click();
    await page.getByRole('button', { name: 'Eliminar entrenamiento' }).click();
    await page.getByRole('button', { name: 'Eliminar', exact: true }).click();
    s = await storedState(page);
    expect(s.workouts).toHaveLength(1);
});

test('cardio con distancia calcula ritmo y kcal', async ({ page }) => {
    await completeOnboarding(page);
    await nav(page, 'Entrenos');
    await page.getByRole('button', { name: 'Registrar entreno' }).click();
    await page.getByRole('radio', { name: 'Cardio' }).click();
    await page.getByLabel('Actividad').selectOption('correr');
    await page.getByLabel('Distancia (km, opcional)').fill('10');
    await page.getByLabel('Duración (minutos)').fill('60');
    await expect(page.getByText('Ritmo: 6:00 min/km')).toBeVisible();
    await page.getByRole('button', { name: 'Guardar' }).click();
    const s = await storedState(page);
    // 10 km/h → MET ≈ 10,03 → (10,03 − 1) × 70 = 632
    expect(s.workouts[0].kcal).toBeGreaterThan(620);
    expect(s.workouts[0].kcal).toBeLessThan(640);
});

test('progreso de entrenamiento y análisis con IA (simulada)', async ({ page }) => {
    let sent = null;
    await mockAI(page);
    await page.route('**/api/ai/training', async (r) => {
        sent = r.request().postDataJSON();
        await r.fulfill({
            json: {
                summary: 'Resumen de prueba.',
                strengths: ['Constancia'],
                improvements: ['Más hombro'],
                recommendations: [{ title: 'Recomendación A', detail: 'Detalle', priority: 'alta' }],
                nextWeekPlan: [{ day: 'Lunes', focus: 'Torso', details: '' }],
                nutritionNotes: 'Nota nutricional.'
            }
        });
    });
    await loadDemo(page);
    await page.goto('/progreso?tab=entreno');
    await expect(page.getByTestId('rule-findings')).toContainText('Buena frecuencia');
    await expect(page.getByRole('img', { name: /1RM estimado de/ })).toBeVisible();
    await page.getByRole('button', { name: 'Analizar' }).click();
    await expect(page.getByTestId('ai-analysis')).toContainText('Recomendación A');
    expect(sent.training.sessions).toBeGreaterThan(5);
    expect(JSON.stringify(sent)).not.toContain('Demo'); // no se envía el nombre
    await page.reload();
    await expect(page.getByTestId('ai-analysis')).toContainText('Resumen de prueba.'); // guardado
});
