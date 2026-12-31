// Several looks at once, side by side: node docs/mockups/menu/sheet.mjs <dist> <out.png> <json file of shots>
// A shot: { p: proto, w, h, n, js?: code run in the page, wait? }
import { chromium } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
const [dist, out, file] = process.argv.slice(2);
const shots = JSON.parse(readFileSync(file, 'utf8'));
const b = await chromium.launch({ channel: 'chrome' });
const page = await b.newPage({ viewport: { width: 100, height: 100 } });
const bad = [];
const url = pathToFileURL(join(dist, 'try.html')).href;
const taken = await Promise.all(shots.map(async (s, k) => {
  const p = await b.newPage({ viewport: { width: Math.max(500, s.w + 40), height: s.h + 40 } });
  p.on('pageerror', (e) => bad.push(`${s.p}: ${e}`));
  await p.goto(`${url}?p=${s.p}&w=${s.w}&h=${s.h}&n=${s.n ?? 30}`);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(150);
  if (s.js) { const r = await p.evaluate(s.js).catch((e) => bad.push(`${s.p} js: ${e}`)); if (typeof r === 'string') console.log(k, s.p, r); await p.waitForTimeout(s.wait ?? 450); }
  const png = await p.locator('.phone').first().screenshot();
  await p.close();
  return png.toString('base64');
}));
await page.setContent(`<body style="margin:0;background:#888;display:flex;flex-wrap:wrap;gap:12px;padding:12px;width:${Number(process.argv[5] ?? 1640)}px">${taken.map((t) => `<img src="data:image/png;base64,${t}">`).join('')}`);
await page.setViewportSize({ width: Number(process.argv[5] ?? 1640) + 24, height: 200 });
await page.screenshot({ path: out, fullPage: true });
if (bad.length) console.log('ERRORS', bad.join('\n'));
await b.close();
