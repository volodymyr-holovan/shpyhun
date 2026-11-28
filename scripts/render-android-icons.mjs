// Renders the legacy launcher PNGs (Android 7.x has no adaptive icons) from the SVG art in public/.
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';

const res = 'android/app/src/main/res';
const sizes = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
const square = readFileSync('public/icon.svg', 'utf8');
const maskable = readFileSync('public/icon-maskable.svg', 'utf8');

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
for (const [dpi, px] of Object.entries(sizes)) {
  for (const [file, svg, round] of [['ic_launcher.png', square, false], ['ic_launcher_round.png', maskable, true]]) {
    const html = `<html><body style="margin:0;background:transparent"><div style="width:${px}px;height:${px}px;${round ? 'border-radius:50%;overflow:hidden' : ''}">${svg.replace('<svg ', `<svg width="${px}" height="${px}" `)}</div></body></html>`;
    await page.setViewportSize({ width: px, height: px });
    await page.setContent(html);
    const buf = await page.locator('div').screenshot({ omitBackground: true });
    writeFileSync(`${res}/mipmap-${dpi}/${file}`, buf);
  }
}
await browser.close();
console.log('ok');
