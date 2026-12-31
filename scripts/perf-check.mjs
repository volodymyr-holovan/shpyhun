#!/usr/bin/env node
/**
 * Frames lost after every tap, with Chrome drawing on the processor (`--disable-gpu`): that is how the app
 * runs on a computer with graphics acceleration switched off, and close to what an old phone does. Opens
 * every game, its setup and a sheet, and the first cards of «Шпигун» and «Зайвий художник».
 *
 *   npm run build && npm run preview          (another terminal)
 *   node scripts/perf-check.mjs [url=http://localhost:4173/] [gpu] [size=1536x695]
 *
 * Fails when one action loses more than 60 ms of frames, or all of them together more than 200 ms.
 */
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
const url = args.find((a) => /^https?:/.test(a)) ?? 'http://localhost:4173/';
const [width, height] = (args.find((a) => a.startsWith('size='))?.slice(5) ?? '1536x695').split('x').map(Number);
const browser = await chromium.launch({ channel: 'chrome', headless: false, args: args.includes('gpu') ? [] : ['--disable-gpu'] });
const page = await (await browser.newContext({ viewport: { width, height }, locale: 'uk-UA', serviceWorkers: 'block' })).newPage();
const lost = new Map();

/** Every frame from the lifted finger on, for `ms`: how long the first change took and how much was dropped. */
async function act(name, target, ms = 600) {
  await target.waitFor();
  await page.evaluate((ms) => {
    window.__frames = new Promise((done) =>
      addEventListener(
        'pointerup',
        () => {
          const from = performance.now();
          const gaps = [];
          let last = from;
          const frame = () => {
            const now = performance.now();
            gaps.push(now - last);
            last = now;
            if (now - from < ms) return void requestAnimationFrame(frame);
            done({ worst: Math.round(Math.max(...gaps)), slow: gaps.filter((g) => g > 20).length, lost: Math.round(gaps.reduce((a, g) => a + Math.max(0, g - 17), 0)) });
          };
          requestAnimationFrame(frame);
        },
        { capture: true, once: true },
      ),
    );
  }, ms);
  await target.click();
  const r = await page.evaluate(() => window.__frames);
  lost.set(name, r.lost);
  console.log(`${name.padEnd(20)} worst frame ${String(r.worst).padStart(3)} ms, slow frames ${String(r.slow).padStart(2)}, lost ${r.lost} ms`);
}

for (const game of ['spy', 'mafia', 'bunker', 'tlumach', 'artist', 'telephone', 'justone', 'codenames', 'balderdash', 'fibs']) {
  await page.goto(url);
  await page.locator('.game-tile').first().waitFor();
  await page.waitForTimeout(1200);
  await act(`${game}: open`, page.locator(`.game-tile--${game}`));
  await act(`${game}: new game`, page.getByRole('button', { name: 'Нова гра' }));
  await act(`${game}: a sheet`, page.locator('.say').first());
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  if (game !== 'spy' && game !== 'artist') continue;
  await act(`${game}: deal`, page.locator('.btn--primary').last());
  await page.waitForTimeout(1000);
  await act(`${game}: open a card`, page.locator('.reveal-pad'));
  await page.waitForTimeout(700);
  await act(`${game}: pass it on`, page.locator('.pass'));
}
await browser.close();

const total = [...lost.values()].reduce((a, b) => a + b, 0);
const bad = [...lost].filter(([, ms]) => ms > 60);
console.log(`\nlost in all ${total} ms`);
if (bad.length || total > 200) {
  console.error(`too slow: ${bad.map(([n]) => n).join(', ') || 'all together'}`);
  process.exit(1);
}
