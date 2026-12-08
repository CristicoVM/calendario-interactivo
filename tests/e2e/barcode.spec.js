import path from 'node:path';
import { expect, test } from '@playwright/test';
import { completeOnboarding, storedState } from './helpers.js';
import { CODE_FULL, CODE_PARTIAL, CODE_UNKNOWN } from './fixtures.js';

const img = (name) => path.resolve('tests/e2e/.generated', `barcode-${name}.png`);
const consumed = async (page) => Number((await page.getByTestId('kcal-consumed').innerText()).replace(/\D/g, ''));

async function openScanner(page) {
    await page.getByRole('button', { name: 'Escanear código de barras' }).click();
    await expect(page.getByRole('dialog', { name: 'Añadir alimento' })).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Código' })).toHaveAttribute('aria-checked', 'true');
}

test('escanea un producto desde una foto, lo añade y la segunda vez lo encuentra sin consultar la red', async ({ page }) => {
    await completeOnboarding(page);
    await openScanner(page);
    // Sin cámara en el navegador de pruebas: se muestra el aviso y se puede seguir con una foto
    await expect(page.getByRole('dialog').getByText(/cámara/i).first()).toBeVisible();

    await page.getByTestId('barcode-image-input').setInputFiles(img('full'));
    await expect(page.getByText('Yogur griego natural (Granja Ejemplo)')).toBeVisible();
    await expect(page.getByTestId('barcode-result')).toContainText(CODE_FULL);
    await expect(page.getByTestId('barcode-result')).toContainText('Open Food Facts');
    await expect(page.getByLabel('Cantidad (gramos)')).toHaveValue('125');
    await page.getByRole('button', { name: 'Añadir', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Añadir alimento' })).toBeHidden();
    expect(await consumed(page)).toBe(144); // 115 kcal/100 g × 125 g

    const s = await storedState(page);
    expect(s.meals[0]).toMatchObject({ name: 'Yogur griego natural (Granja Ejemplo)', grams: 125, source: 'barcode' });
    expect(s.customFoods[0]).toMatchObject({ barcode: CODE_FULL, category: 'Escaneados', brand: 'Granja Ejemplo' });

    // Segunda vez: escrito a mano, sale de "tus productos" sin ninguna petición de red
    const lookups = [];
    page.on('request', (r) => r.url().includes('/api/food/barcode') && lookups.push(r.url()));
    await openScanner(page);
    await page.getByLabel('O escribe el código').fill(CODE_FULL);
    await page.getByRole('button', { name: 'Buscar', exact: true }).click();
    await expect(page.getByText('Guardado en tus productos')).toBeVisible();
    expect(lookups).toEqual([]);
});

test('producto con datos incompletos: se completan con la etiqueta y se guarda', async ({ page }) => {
    await completeOnboarding(page);
    await openScanner(page);
    await page.getByTestId('barcode-image-input').setInputFiles(img('partial'));
    await expect(page.getByTestId('barcode-notfound')).toContainText('Faltan datos nutricionales');
    await page.getByRole('button', { name: 'Introducir datos de la etiqueta' }).click();

    await expect(page.getByText(`Producto ${CODE_PARTIAL}`)).toBeVisible();
    await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue('Galletas de avena (Horno Ejemplo)');
    await expect(page.getByLabel('Calorías (kcal)')).toHaveValue('460');
    await expect(page.getByLabel('Carbohidratos (g)')).toHaveValue('65');
    await expect(page.getByLabel('Proteína (g)')).toHaveValue('');
    await page.getByLabel('Cantidad consumida (g)').fill('30');
    await page.getByLabel('Proteína (g)').fill('9');
    await page.getByLabel('Grasa (g)').fill('16');
    await expect(page.getByRole('checkbox', { name: /escanearlo la próxima vez/ })).toBeChecked();
    await page.getByRole('button', { name: 'Añadir', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Añadir alimento' })).toBeHidden();

    const s = await storedState(page);
    expect(s.customFoods[0]).toMatchObject({ barcode: CODE_PARTIAL, per100: { kcal: 460, protein: 9, carbs: 65, fat: 16 } });
    expect(await consumed(page)).toBe(138);
});

test('código desconocido y código mal escrito', async ({ page }) => {
    await completeOnboarding(page);
    await openScanner(page);
    await page.getByLabel('O escribe el código').fill('1234567890123');
    await page.getByRole('button', { name: 'Buscar', exact: true }).click();
    await expect(page.getByText(/Código no válido/)).toBeVisible();

    await page.getByLabel('O escribe el código').fill(CODE_UNKNOWN);
    await page.getByRole('button', { name: 'Buscar', exact: true }).click();
    await expect(page.getByTestId('barcode-notfound')).toContainText('Producto no encontrado');
    await page.getByRole('button', { name: 'Introducir datos de la etiqueta' }).click();
    await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue('');
    await expect(page.getByText(`Producto ${CODE_UNKNOWN}`)).toBeVisible();
});

test('una foto sin código de barras muestra un aviso', async ({ page }) => {
    await completeOnboarding(page);
    await openScanner(page);
    await page.getByTestId('barcode-image-input').setInputFiles(path.resolve('tests/fixtures/plato.jpg'));
    await expect(page.getByText('No se encontró ningún código de barras en la foto.', { exact: false })).toBeVisible();
});
