import { expect, test } from '@playwright/test';
import { completeOnboarding, nav, storedState } from './helpers.js';

const PLAN = {
    summary: 'Plan de 4 comidas para perder grasa sin pasar hambre.',
    dailyTargets: { kcal: 2200, protein: 150, carbs: 230, fat: 70 },
    meals: [
        {
            mealType: 'breakfast',
            name: 'Desayuno',
            time: '08:00',
            options: [
                { title: 'Avena con yogur y fresas', ingredients: [{ food: 'Avena', grams: 60 }, { food: 'Yogur griego', grams: 170 }], kcal: 450, protein: 30, carbs: 55, fat: 12, prep: 'Mezcla y listo.' },
                { title: 'Tostadas con huevo', ingredients: [{ food: 'Pan integral', grams: 80 }, { food: 'Huevos', grams: 120 }], kcal: 430, protein: 25, carbs: 40, fat: 16, prep: 'Huevos revueltos.' }
            ]
        }
    ],
    shoppingList: [{ category: 'Proteínas', items: ['Yogur griego', 'Huevos'] }],
    tips: ['Bebe agua antes de cada comida.'],
    warnings: []
};

test('plan nutricional: cuestionario, plan de la IA (simulada) y añadir una opción al diario', async ({ page }) => {
    let sent = null;
    await page.route('**/api/ai/diet', async (r) => {
        sent = r.request().postDataJSON();
        await r.fulfill({ json: PLAN });
    });
    await completeOnboarding(page);
    await nav(page, 'Comidas');
    await page.getByRole('button', { name: 'Crear mi plan con IA' }).click();
    const dialog = page.getByRole('dialog', { name: 'Tu plan nutricional' });
    await dialog.getByRole('radio', { name: 'Vegetariana' }).click();
    await expect(dialog.getByRole('checkbox', { name: 'Pollo' })).toBeDisabled();
    await dialog.getByRole('checkbox', { name: 'Tofu' }).click();
    await dialog.getByRole('checkbox', { name: 'Calabacín' }).click();
    await dialog.getByLabel('Alergias o alimentos que no comes (opcional)').fill('mariscos');
    await dialog.getByRole('button', { name: 'Crear mi plan' }).click();

    const plan = page.getByTestId('diet-plan');
    await expect(plan.getByText('Avena con yogur y fresas')).toBeVisible();
    expect(sent.preferences.dietType).toBe('vegetariana');
    expect(sent.preferences.proteins).toEqual(expect.arrayContaining(['Huevos', 'Lentejas', 'Tofu']));
    expect(sent.preferences.proteins).not.toContain('Pollo');
    expect(sent.preferences.avoid).toBe('mariscos');
    expect(JSON.stringify(sent)).not.toContain('Alex');

    await plan.getByRole('button', { name: 'Añadir al diario de hoy' }).first().click();
    await expect.poll(async () => (await storedState(page)).meals.map((m) => m.name)).toContain('Avena con yogur y fresas');
    await plan.getByRole('button', { name: 'Ver lista de la compra' }).click();
    await expect(plan.getByText('· Yogur griego')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('diet-plan-card').getByRole('button', { name: 'Ver mi plan' })).toBeVisible();
    expect((await storedState(page)).settings.dietPlan.preferences.dietType).toBe('vegetariana');
});

test('elegir músculos en el cuerpo genera la rutina con esos músculos', async ({ page }) => {
    await completeOnboarding(page);
    await nav(page, 'Entrenos');
    const card = page.getByTestId('recommend-card');
    await card.getByRole('radio', { name: 'Elegir músculos' }).click();
    const map = card.getByTestId('body-map');
    await expect(map).toBeVisible();
    // Tocar el pecho en la figura de frente y elegir hombros y cuádriceps en la lista
    await map.locator('svg').first().locator('path').nth(7).click();
    await map.getByRole('checkbox', { name: 'Hombros' }).click();
    await map.getByRole('checkbox', { name: 'Cuádriceps' }).click();
    await expect(map.getByRole('checkbox', { name: 'Pecho' })).toHaveAttribute('aria-checked', 'true');
    await expect(card.getByTestId('recommend-day')).toHaveText('A tu medida: pecho, hombros y cuádriceps');
    await expect(card.locator('ol > li')).toHaveCount(6);
    await card.getByRole('button', { name: 'Empezar este entreno' }).click();
    await page.getByRole('button', { name: 'Guardar' }).click();
    const muscles = new Set((await storedState(page)).workouts.at(-1).exercises.map((e) => e.muscle));
    expect([...muscles].sort()).toEqual(['chest', 'quads', 'shoulders']);
});

test('cardio: sesión de cinta con velocidad e inclinación, y contador de pasos', async ({ page }) => {
    // Como en un iPhone que concede el permiso del sensor de movimiento
    await page.addInitScript(() => {
        window.DeviceMotionEvent.requestPermission = async () => 'granted';
    });
    await completeOnboarding(page);
    await nav(page, 'Entrenos');
    const card = page.getByTestId('cardio-card');
    await card.getByRole('radio', { name: 'Intermedio' }).click();
    const table = card.getByTestId('treadmill-table');
    // Objetivo «mantener»: primero intervalos (★)
    await expect(card.getByRole('radio', { name: 'Intervalos ★' })).toHaveAttribute('aria-checked', 'true');
    await card.getByRole('radio', { name: /Caminata en pendiente/ }).click();
    await expect(table).toContainText('Caminata en subida');
    await expect(table).toContainText('5,5 km/h');
    await expect(table).toContainText('9 %');
    await card.getByRole('radio', { name: /Intervalos/ }).click();
    await expect(table).toContainText('Rápido ×6');
    await expect(table).toContainText('1,5 c/u');
    await card.getByRole('button', { name: 'Registrar esta sesión' }).click();
    await expect(page.getByLabel('Actividad')).toHaveValue('cinta');
    await page.getByRole('button', { name: 'Guardar' }).click();
    const w = (await storedState(page)).workouts.at(-1);
    expect(w).toMatchObject({ activityId: 'cinta', durationMin: 25 });
    expect(w.kcal).toBeGreaterThan(100);

    await card.getByRole('radio', { name: 'Sin cinta: contar pasos' }).click();
    const counter = card.getByTestId('step-counter');
    await counter.getByRole('button', { name: 'Empezar a contar' }).click();
    await expect(counter.getByRole('button', { name: 'Pausar' })).toBeVisible();
    // Simula el acelerómetro: 20 pasos
    await page.evaluate(async () => {
        const fire = (y, t) => {
            const e = new Event('devicemotion');
            Object.defineProperty(e, 'accelerationIncludingGravity', { value: { x: 0, y, z: 0 } });
            Object.defineProperty(e, 'timeStamp', { value: t });
            window.dispatchEvent(e);
        };
        let t = 1000;
        for (let i = 0; i < 40; i++) fire(9.81, (t += 20));
        for (let s = 0; s < 20; s++) {
            for (let i = 0; i < 10; i++) fire(13.5, (t += 20));
            for (let i = 0; i < 20; i++) fire(9.0, (t += 20));
        }
    });
    await expect(counter.getByTestId('step-count')).toHaveText('20');
    await counter.getByRole('button', { name: 'Terminar y guardar' }).click();
    await expect(page.getByLabel('Actividad')).toHaveValue('caminar');
    await page.getByRole('button', { name: 'Guardar' }).click();
    expect((await storedState(page)).workouts.at(-1).steps).toBe(20);
});

test('recordatorios de agua: configurar cada cuánto y cuántos ml', async ({ page, context }) => {
    await context.grantPermissions(['notifications']);
    await completeOnboarding(page);
    await page.getByRole('button', { name: 'Configurar recordatorios de agua' }).click();
    const dialog = page.getByRole('dialog', { name: 'Recordatorios de agua' });
    await dialog.getByLabel('Avisarme cada').selectOption('45');
    await dialog.getByLabel('Cantidad a beber en cada aviso').selectOption('300');
    await expect(dialog.getByTestId('water-plan')).toContainText('18 avisos de 300 ml = 5,4 L al día');
    await dialog.getByRole('button', { name: 'Activar recordatorios' }).click();
    await expect(page.getByText('Te recordaré beber 300 ml cada 45 min')).toBeVisible();
    expect((await storedState(page)).settings.waterReminder).toMatchObject({ enabled: true, everyMin: 45, ml: 300 });
    await expect(page.getByRole('button', { name: 'Recordatorios de agua activados' })).toBeVisible();
});
