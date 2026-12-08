import path from 'node:path';
import { expect, test } from '@playwright/test';
import { completeOnboarding } from './helpers.js';
import { CODE_FULL } from './fixtures.js';

// Cámara falsa de Chromium que emite un vídeo con un código EAN-13 real.
test.use({
    permissions: ['camera'],
    launchOptions: {
        args: [
            '--use-fake-ui-for-media-stream',
            '--use-fake-device-for-media-stream',
            `--use-file-for-fake-video-capture=${path.resolve('tests/e2e/.generated/barcode-full.y4m')}`
        ]
    }
});

test('detecta el código con la cámara en vivo y muestra el producto', async ({ page }) => {
    await completeOnboarding(page);
    await page.getByRole('button', { name: 'Escanear código de barras' }).click();
    await expect(page.getByTestId('barcode-result')).toContainText(CODE_FULL, { timeout: 15_000 });
    await expect(page.getByText('Yogur griego natural (Granja Ejemplo)')).toBeVisible();
});
