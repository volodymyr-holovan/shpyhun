/**
 * Walks through the review page as the reviewer does (docs/concepts/24-german.md): change, choose a variant,
 * approve, remark, close, come back, go on in another browser. The folder is a stand-in, the page is the built one.
 *
 *   node scripts/build-review.mjs && node scripts/review-flow.mjs
 */
import { chromium } from '@playwright/test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const PAGE = `file:///${resolve('review-dist/Spion-auf-Deutsch/Spion-auf-Deutsch.html').replaceAll('\\', '/')}`;
const OUT = 'test-results/review';
mkdirSync(OUT, { recursive: true });
let bad = 0;
const is = (what, ok, more = '') => {
  if (!ok) bad++;
  console.log(`${ok ? '✓' : '✗'} ${what}${ok ? '' : ` ${more}`}`);
};
/** A folder in the memory of this script, reached through the page. */
const disk = new Map([['Spion-auf-Deutsch.html', '']]);
const withFolder = async (ctx) => {
  await ctx.exposeFunction('__read', (n) => disk.get(n) ?? null);
  await ctx.exposeFunction('__write', (n, t) => void disk.set(n, t));
};
const useFolder = (p) =>
  p.evaluate(() =>
    window.__page.useFolder({
      name: 'Spion-auf-Deutsch',
      async getFileHandle(n, o) {
        if ((await window.__read(n)) === null && !o?.create) throw new Error('not found');
        return { getFile: async () => ({ text: () => window.__read(n) }), createWritable: async () => { let all = ''; return { write: async (t) => void (all += t), close: () => window.__write(n, all) }; } };
      },
    }),
  );
const errors = [];
const open = async (ctx) => {
  const p = await ctx.newPage();
  p.setDefaultTimeout(6000);
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(PAGE);
  await p.waitForFunction(() => !!window.__page);
  return p;
};
const file = () => JSON.parse(disk.get('korrekturen.json') ?? '{"freigegeben":[],"anmerkungenOhneFreigabe":[]}');
const row = (p, text) => p.locator('.row', { hasText: text }).first();

const dir = mkdtempSync(join(tmpdir(), 'review-'));
const first = await chromium.launchPersistentContext(dir, { channel: 'chrome', viewport: { width: 1440, height: 900 } });
await withFolder(first);
let p = await open(first);
await useFolder(p);
await p.getByRole('navigation').getByRole('button', { name: /^Spion/ }).click();
await p.getByRole('combobox', { name: 'Abschnitt' }).selectOption('Startseite');
const rows = p.locator('.row');
is('the table has rows', (await rows.count()) > 5);
// 1. approve as it is
const one = (await rows.nth(0).locator('.row__de').innerText()).trim();
await rows.nth(0).getByRole('button', { name: 'Passt' }).click();
// 2. change
await rows.nth(1).locator('.row__de').click();
const field = rows.nth(1).locator('.editor .field').first();
const was = await field.inputValue();
await field.fill(`${was} ganz anders`);
await p.waitForTimeout(1600);
is('a change that is not approved is not in the file', !file().freigegeben.some((x) => String(x.jetzt).includes('ganz anders')));
await field.press('Control+Enter');
// 3. a remark without approval
await rows.nth(3).getByRole('button', { name: 'Anmerkung' }).or(rows.nth(3).getByRole('button', { name: /Variante/ })).first().click();
await rows.nth(3).locator('.field--note').fill('springt beim Öffnen');
// 4. a variant
const varied = await p.evaluate(() => [...window.__page.byId.values()].find((i) => i.alt.length && i.area === 'mafia' && typeof i.de === 'string').id);
await p.evaluate((id) => window.__page.reveal(window.__page.byId.get(id)), varied);
await p.waitForTimeout(300);
const openRow = p.locator('.row.is-open, .row:has(.editor)').first();
await openRow.locator('.choice').nth(1).click();
await openRow.getByRole('button', { name: 'Passt' }).click();
await p.waitForTimeout(1700);
let f = file();
is('approved as it was', f.freigegeben.some((x) => x.art === 'unverändert' && String(x.vorher).startsWith(one.slice(0, 8))), JSON.stringify(f.freigegeben));
is('approved after a change, with Strg+Enter', f.freigegeben.some((x) => x.art === 'geändert' && x.jetzt === `${was} ganz anders`));
is('the chosen variant', f.freigegeben.some((x) => x.id === varied && x.art === 'Variante'));
is('the remark stands apart', f.anmerkungenOhneFreigabe.length === 1 && f.anmerkungenOhneFreigabe[0].anmerkung === 'springt beim Öffnen');
is('nothing else in the file', f.freigegeben.length === 3, String(f.freigegeben.length));
// 5. a placeholder that got lost must not be approved
const slot = await p.evaluate(() => [...window.__page.byId.values()].find((i) => i.area === 'spy' && typeof i.de === 'string' && /\{\w+\}/.test(i.de)).id);
await p.evaluate((id) => window.__page.reveal(window.__page.byId.get(id)), slot);
await p.waitForTimeout(200);
await p.locator('.row:has(.editor) .editor .field').first().fill('ohne alles');
is('a lost placeholder is said', (await p.locator('.editor .bad').count()) > 0);
await p.locator('.row:has(.editor) .editor .field').first().press('Control+Enter');
await p.waitForTimeout(1500);
is('and cannot be approved', !file().freigegeben.some((x) => x.id === slot));
await p.screenshot({ path: `${OUT}/flow-1.png` });
await p.close();
// 6. closed and opened again
p = await open(first);
const back = await p.evaluate(() => window.__page.entries.value.size);
is('everything is there after closing the page', back === 5, String(back));
await p.screenshot({ path: `${OUT}/flow-2.png` });
await first.close();
rmSync(dir, { recursive: true, force: true });
// 7. another browser, only the folder came along
const browser = await chromium.launch({ channel: 'chrome' });
const second = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
await withFolder(second);
p = await open(second);
is('another browser starts empty', (await p.evaluate(() => window.__page.entries.value.size)) === 0);
await useFolder(p);
is('and takes the work from the folder', (await p.evaluate(() => window.__page.entries.value.size)) === 5);
await p.getByRole('navigation').getByRole('button', { name: 'Meine Korrekturen' }).click();
await p.waitForTimeout(300);
await p.screenshot({ path: `${OUT}/flow-3.png` });
// 8. without a folder: a download
const third = await browser.newContext({ acceptDownloads: true });
p = await open(third);
const [d] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'korrekturen.json herunterladen' }).click()]);
is('the file can be downloaded', JSON.parse(readFileSync(await d.path(), 'utf8')).datei.includes('Spion'));
is('no errors', !errors.length, errors.join(' | '));
await browser.close();
process.exitCode = bad ? 1 : 0;
