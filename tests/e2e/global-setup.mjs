// Genera las imágenes de códigos de barras y el vídeo para la cámara falsa de Chromium.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { ean13Svg } from './ean13.js';
import { CODE_FULL, CODE_PARTIAL, CODE_UNKNOWN } from './fixtures.js';

export const GENERATED = path.resolve('tests/e2e/.generated');

export default async function globalSetup() {
    fs.mkdirSync(GENERATED, { recursive: true });
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 640, height: 480 } });
    for (const [name, code] of [['full', CODE_FULL], ['partial', CODE_PARTIAL], ['unknown', CODE_UNKNOWN]]) {
        await page.setContent(`<body style="margin:0">${ean13Svg(code)}</body>`);
        await page.screenshot({ path: path.join(GENERATED, `barcode-${name}.png`) });
    }
    await browser.close();
    // Vídeo Y4M para --use-file-for-fake-video-capture (Chromium lo reproduce en bucle).
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-loop', '1', '-i', path.join(GENERATED, 'barcode-full.png'), '-t', '2', '-r', '10', '-pix_fmt', 'yuv420p', path.join(GENERATED, 'barcode-full.y4m')]);
}
