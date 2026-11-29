// Renders the iOS app icon (1024², opaque) and launch images (2732², night stock with the mark)
// from the SVG art in public/. Run after changing the icon: node scripts/render-ios-assets.mjs
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const assets = 'ios/App/App/Assets.xcassets';
const art = readFileSync('public/icon-maskable.svg', 'utf8');
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();

async function render(size, html, out) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0">${html}</body></html>`);
  writeFileSync(out, await page.screenshot({ type: 'png', omitBackground: false }));
  // App Store rejects icons with an alpha channel: flatten to RGB.
  execFileSync('python', ['-c', `from PIL import Image; Image.open(r"${out}").convert("RGB").save(r"${out}", optimize=True)`]);
}

// iOS masks the icon itself: full-bleed square art.
await render(1024, art.replace('<svg ', '<svg width="1024" height="1024" '), `${assets}/AppIcon.appiconset/AppIcon-512@2x.png`);

const splash = `<div style="width:2732px;height:2732px;background:#17130f;display:grid;place-items:center">${art.replace('<svg ', '<svg width="560" height="560" ').replace('<rect width="512" height="512" fill="#17130f"/>', '')}</div>`;
for (const f of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) {
  await render(2732, splash, `${assets}/Splash.imageset/${f}`);
}
await browser.close();
console.log('ok');
