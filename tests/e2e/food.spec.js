import { test, expect } from '@playwright/test';
import { completeOnboarding, mockAI, nav, storedState } from './helpers.js';

test('buscar, añadir, editar, eliminar y deshacer un alimento', async ({ page }) => {
    await completeOnboarding(page);
    await page.getByRole('button', { name: 'Buscar alimento' }).click();
    await page.getByLabel('Buscar alimento').fill('platano');
    await page.getByRole('button', { name: /^Plátano Frutas/ }).click();
    await page.getByLabel('Cantidad (gramos)').fill('200');
    await page.getByRole('radio', { name: 'Desayuno' }).click();
    await page.getByRole('button', { name: 'Añadir', exact: true }).click();
    // 200 g × 89 kcal/100 g = 178 kcal
    await expect(page.getByTestId('kcal-consumed')).toHaveText('178 kcal');
    await expect(page.getByTestId('kcal-remaining')).toHaveText('2382');

    await nav(page, 'Comidas');
    await page.getByRole('button', { name: /Plátano.*200 g/ }).click();
    await page.getByLabel('Cantidad (gramos)').fill('100');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.getByRole('button', { name: /Plátano.*100 g/ })).toBeVisible();
    await expect(page.getByText('89 / 2560 kcal')).toBeVisible();

    await page.getByRole('button', { name: /Plátano.*100 g/ }).click();
    await page.getByRole('button', { name: 'Eliminar' }).click();
    await expect(page.getByRole('button', { name: /Plátano/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'Deshacer' }).last().click();
    await expect(page.getByRole('button', { name: /Plátano.*100 g/ })).toBeVisible();
    expect((await storedState(page)).meals).toHaveLength(1);
});

test('entrada manual con validación y guardado en «Mis alimentos»', async ({ page }) => {
    await completeOnboarding(page);
    await page.getByRole('button', { name: 'Buscar alimento' }).click();
    await page.getByRole('radio', { name: 'Manual' }).click();
    await page.getByRole('button', { name: 'Añadir', exact: true }).click();
    await expect(page.getByText('Escribe el nombre del alimento.')).toBeVisible();

    await page.getByLabel('Nombre', { exact: true }).fill('Barrita proteica');
    await page.getByLabel('Cantidad consumida (g)').fill('60');
    await page.getByLabel('Calorías (kcal)').fill('360');
    await page.getByLabel('Proteína (g)').fill('70');
    await page.getByLabel('Carbohidratos (g)').fill('40');
    await page.getByLabel('Grasa (g)').fill('10');
    await page.getByRole('button', { name: 'Añadir', exact: true }).click();
    await expect(page.getByText('no pueden superar 100 g')).toBeVisible();

    await page.getByLabel('Proteína (g)').fill('33');
    await page.getByLabel('Carbohidratos (g)').fill('35');
    await page.getByLabel('Grasa (g)').fill('12');
    await page.getByText('Guardar en «Mis alimentos»').click();
    await page.getByRole('button', { name: 'Añadir', exact: true }).click();
    // 60 g × 360/100 = 216 kcal
    await expect(page.getByTestId('kcal-consumed')).toHaveText('216 kcal');

    await page.getByRole('button', { name: 'Buscar alimento' }).click();
    await page.getByLabel('Buscar alimento').fill('barrita prote');
    await expect(page.getByRole('button', { name: /Barrita proteica/ })).toBeVisible();
});

test('copiar las comidas del día anterior', async ({ page }) => {
    await completeOnboarding(page);
    await nav(page, 'Comidas');
    await page.getByRole('button', { name: 'Día anterior' }).click();
    await page.getByRole('button', { name: 'Añadir a desayuno' }).click();
    await page.getByLabel('Buscar alimento').fill('avena');
    await page.getByRole('button', { name: /Copos de avena/ }).click();
    await page.getByRole('button', { name: 'Añadir', exact: true }).click();
    await page.getByRole('button', { name: 'Día siguiente' }).click();
    await expect(page.getByTestId('current-date')).toHaveText('Hoy');
    await page.getByRole('button', { name: /Copiar las comidas del día anterior \(1\)/ }).click();
    await expect(page.getByRole('button', { name: /Copos de avena.*40 g/ })).toBeVisible();
});

const FOOD = {
    isFood: true,
    description: 'Arroz con pollo y brócoli',
    items: [
        { name: 'Arroz blanco cocido', estimatedGrams: 200, confidence: 'alta', per100: { kcal: 130, protein: 2.7, carbs: 28.2, fat: 0.3, fiber: 0.4 }, notes: '' },
        { name: 'Pollo a la plancha', estimatedGrams: 100, confidence: 'media', per100: { kcal: 165, protein: 31, carbs: 0, fat: 3.6, fiber: 0 }, notes: '' },
        { name: 'Brócoli', estimatedGrams: 100, confidence: 'baja', per100: { kcal: 35, protein: 2.4, carbs: 7.2, fat: 0.4, fiber: 3.3 }, notes: '' }
    ],
    warnings: []
};

test('foto con IA: revisar, corregir, descartar y guardar', async ({ page }) => {
    await mockAI(page, { food: FOOD });
    let sentBody = null;
    await page.route('**/api/ai/food', async (r) => {
        sentBody = r.request().postDataJSON();
        await r.fulfill({ json: FOOD });
    });
    await completeOnboarding(page);
    await page.getByRole('button', { name: 'Foto de comida' }).click();
    await page.getByTestId('gallery-input').setInputFiles('tests/fixtures/plato.jpg');
    await expect(page.getByRole('img', { name: 'Foto de la comida' })).toBeVisible();
    await page.getByRole('button', { name: 'Analizar con IA' }).click();
    await expect(page.getByRole('list', { name: 'Alimentos detectados' })).toBeVisible();
    expect(sentBody.mediaType).toBe('image/jpeg');
    expect(sentBody.imageBase64.length).toBeGreaterThan(1000);

    await page.getByLabel('Gramos de Pollo a la plancha').fill('150');
    await page.getByLabel('Incluir Brócoli').uncheck();
    await page.getByRole('radio', { name: 'Almuerzo' }).click();
    await page.getByRole('button', { name: 'Añadir 2 alimentos' }).click();
    // 200 g arroz (260) + 150 g pollo (247,5) = 507,5 → 508
    await expect(page.getByTestId('kcal-consumed')).toHaveText('508 kcal');
    const s = await storedState(page);
    expect(s.meals.map((m) => [m.name, m.grams, m.source, m.mealType])).toEqual([
        ['Arroz blanco cocido', 200, 'ai', 'lunch'],
        ['Pollo a la plancha', 150, 'ai', 'lunch']
    ]);
});

test('describir con IA y sustituir por valores de la base de datos', async ({ page }) => {
    await mockAI(page, { food: { ...FOOD, items: [{ ...FOOD.items[0], per100: { kcal: 150, protein: 3, carbs: 33, fat: 0.5, fiber: 0.5 } }] } });
    await completeOnboarding(page);
    await page.getByRole('button', { name: 'Buscar alimento' }).click();
    await page.getByRole('radio', { name: 'Describir' }).click();
    await page.getByLabel('Describe lo que has comido').fill('Un plato de arroz blanco');
    await page.getByRole('button', { name: 'Analizar con IA' }).click();
    await page.getByRole('button', { name: /Usar valores de «Arroz blanco cocido»/ }).click();
    await expect(page.getByText('Valores de la base de datos')).toBeVisible();
    await page.getByRole('button', { name: 'Añadir 1 alimento' }).click();
    await expect(page.getByTestId('kcal-consumed')).toHaveText('260 kcal');
    expect((await storedState(page)).meals[0]).toMatchObject({ source: 'db', foodId: 'arroz-blanco' });
});

test('error de la IA se muestra al usuario', async ({ page }) => {
    await mockAI(page, { food: { error: 'Se ha alcanzado el límite de peticiones de la IA.' }, foodStatus: 429 });
    await completeOnboarding(page);
    await page.getByRole('button', { name: 'Buscar alimento' }).click();
    await page.getByRole('radio', { name: 'Describir' }).click();
    await page.getByLabel('Describe lo que has comido').fill('pizza');
    await page.getByRole('button', { name: 'Analizar con IA' }).click();
    await expect(page.getByText('Se ha alcanzado el límite de peticiones de la IA.')).toBeVisible();
});

test('sin clave de API la IA aparece como no disponible y el servidor lo confirma', async ({ page, request }) => {
    const res = await request.post('/api/ai/food', { data: { text: 'pizza' } });
    expect(res.status()).toBe(503);
    await completeOnboarding(page);
    await page.getByRole('button', { name: 'Foto de comida' }).click();
    await expect(page.getByText('Reconocimiento con IA no disponible')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('agua: añadir y quitar vasos', async ({ page }) => {
    await completeOnboarding(page);
    await page.getByRole('button', { name: 'Añadir un vaso (250 ml)' }).click();
    await page.getByRole('button', { name: 'Añadir un vaso (250 ml)' }).click();
    await page.getByRole('button', { name: 'Quitar un vaso (250 ml)' }).click();
    await expect(page.getByTestId('water-amount')).toContainText('0,25 L');
});
