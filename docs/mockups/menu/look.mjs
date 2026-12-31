// Pictures of the prototypes: node docs/mockups/menu/look.mjs <dist> <out.png> "w=390&h=844&n=30&p=pile,deck" [js to run in the page]
import { chromium } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
const [dist, out, query = '', js = ''] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage({ viewport: { width: 1660, height: 900 }, deviceScaleFactor: 1 });
const bad = [];
p.on('pageerror', (e) => bad.push(String(e)));
await p.goto(`${pathToFileURL(join(dist, 'try.html'))}?${query}`);
await p.evaluate(() => document.fonts.ready);
await p.waitForTimeout(300);
if (query.includes('boxes')) console.log(JSON.stringify(await p.evaluate('window.boxes')));
else {
  if (js) { console.log(await p.evaluate(js)); await p.waitForTimeout(500); }
  await p.screenshot({ path: out, fullPage: true });
}
if (bad.length) console.log('ERRORS', bad.slice(0, 5));
await b.close();
