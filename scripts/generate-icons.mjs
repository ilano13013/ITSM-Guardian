// Génère les icônes PNG de l'extension à partir du logo SVG (rendu local via Chromium/Playwright).
import { chromium } from 'playwright';
import { readFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const svg = readFileSync(resolve(root, 'public/brand/logo-mark.svg'), 'utf8');
mkdirSync(resolve(root, 'public/icons'), { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
for (const size of [16, 32, 48, 128]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  await page.screenshot({ path: resolve(root, `public/icons/icon${size}.png`), omitBackground: true });
}
await browser.close();
console.log('Icônes générées dans public/icons/');
