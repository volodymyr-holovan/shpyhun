#!/usr/bin/env node
/**
 * What a phone may do to saved data, on purpose: a half-written value, a number where a list was, a list
 * twice as long, a text of thousands of letters, nothing at all. The app must still open, say what it could
 * not read and let every game be played (CLAUDE.md, «Defensive data handling»).
 *
 * It puts a game in progress on the screen (scripts/sweep), takes everything the phone has saved, spoils a
 * few places of it, starts the app with that and goes through the menu into the game and back into the
 * round. It asks for: no error on the page, never a blank screen, no sideways scrolling, a menu that works.
 *
 *   npm run dev                                          (makes the saved data)
 *   npm run build && npx vite preview --port 4173        (is started with the spoiled data)
 *   node scripts/spoil.mjs [filter] [seed=1] [times=60] [jobs=3] [dev=http://localhost:5173/] [app=http://localhost:4173/]
 */
import { chromium } from '@playwright/test';
import { allStates } from './sweep/states.mjs';

const args = process.argv.slice(2);
const opt = (name, d) => args.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1) ?? d;
const FILTER = new RegExp(args.find((a) => !a.includes('=')) ?? '');
const [SEED, TIMES, JOBS] = [Number(opt('seed', 1)), Number(opt('times', 60)), Number(opt('jobs', 3))];
const DEV = opt('dev', 'http://localhost:5173/');
const APP = opt('app', 'http://localhost:4173/');

/** A state of each game with as much saved as there can be, and the name on its field in the menu. */
const GAMES = [
  ['round', 'Шпигун'],
  ['near-round', 'Шпигун'],
  ['mafia-day', 'Мафія'],
  ['bk-vote-count', 'Бункер'],
  ['mafia-night-cover', 'Мафія'],
  ['tl-review', 'Alias'],
  ['art-draw', 'Зайвий художник'],
  ['tel-draw-on', 'Зіпсований телефон'],
  ['jo-guess-many', 'Just One'],
  ['cn-board', 'Codenames'],
  ['ba-vote', '17%'],
  ['fi-vote-many', 'Брехалище'],
  ['fi-cover-many', 'Брехалище'],
];

let s = SEED;
const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0), ((s ^ (s >>> 15)) >>> 0) / 2 ** 32);
const pick = (xs) => xs[Math.floor(rnd() * xs.length)];
const BAD = () => pick([null, -1, 0, 1e9, 0.5, '', '0', true, [], {}, [null], 'а'.repeat(5000), '<img src=x onerror=alert(1)>', ['\u0000'], { __proto__: null, length: 9 }, 'constructor', '𝕏‮ы']);

/** One place of a value is replaced, dropped, doubled or turned round. */
function spoil(v) {
  if (v === null || typeof v !== 'object' || rnd() < 0.12) return BAD();
  const keys = Object.keys(v);
  if (!keys.length) return BAD();
  const k = pick(keys);
  if (Array.isArray(v)) {
    const at = Number(k), out = [...v];
    const how = rnd();
    if (how < 0.15) out.splice(at, 1);
    else if (how < 0.3) out.splice(at, 0, out[at]);
    else if (how < 0.38) out.reverse();
    else if (how < 0.44 && JSON.stringify(v).length < 2000) return Array.from({ length: 2000 }, (_, i) => v[i % v.length]);
    else out[at] = spoil(out[at]);
    return out;
  }
  const out = { ...v };
  if (rnd() < 0.15) delete out[k];
  else out[k] = spoil(out[k]);
  return out;
}
function spoilText(text) {
  const how = rnd();
  if (how < 0.08) return text.slice(0, Math.floor(text.length * rnd()));
  if (how < 0.11) return pick(['', '{', 'null', '[]', '0', 'undefined']);
  try {
    let v = JSON.parse(text);
    for (let i = 0, n = 1 + Math.floor(rnd() * 3); i < n; i++) v = spoil(v);
    return JSON.stringify(v) ?? 'null';
  } catch {
    return `${text}}`;
  }
}

const { STATES } = await allStates();
const browser = await chromium.launch({ channel: 'chrome' });
const size = { width: 360, height: 640 };
const wrong = [];
let starts = 0, resumed = 0;

async function saved(id) {
  const state = STATES.find((x) => x.id === id) ?? STATES.find((x) => x.id.startsWith(id));
  if (!state) throw new Error(`no state ${id}`);
  const p = await browser.newPage({ viewport: size, locale: 'uk-UA' });
  await p.goto(DEV);
  await p.waitForFunction(() => window.__shpyhun?.store && document.querySelector('.screen'), null, { timeout: 60_000 });
  if (typeof state.go === 'string') await p.evaluate(state.go);
  else await state.go(p);
  await p.waitForTimeout(900); // everything is stored a moment later
  const all = await p.evaluate(() => Object.entries(localStorage));
  await p.close();
  return all;
}

async function run([id, name]) {
  const all = await saved(id);
  const keys = all.map(([k]) => k).filter((k) => k.startsWith('shpyhun.'));
  const ctx = await browser.newContext({ viewport: size, locale: 'uk-UA', serviceWorkers: 'block' });
  await ctx.addInitScript(() => {
    if (!sessionStorage.getItem('spoiled') && window.name) {
      localStorage.clear();
      for (const [k, v] of JSON.parse(window.name)) localStorage.setItem(k, v);
      sessionStorage.setItem('spoiled', '1');
    }
  });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  p.on('dialog', (d) => (errors.push(`dialog ${d.message()}`), d.dismiss()));
  for (let i = 0; i < TIMES && wrong.length < 25; i++) {
    const chosen = new Set([pick(keys.filter((k) => /:game|\.game/.test(k)).concat(keys)), pick(keys)]);
    const data = all.map(([k, v]) => [k, chosen.has(k) ? spoilText(v) : v]);
    errors.length = 0;
    let where = 'the start';
    try {
      await p.evaluate((d) => { sessionStorage.clear(); window.name = d; }, JSON.stringify(data)).catch(() => {});
      if (!i) { await p.goto(APP); await p.evaluate((d) => { sessionStorage.clear(); window.name = d; }, JSON.stringify(data)); }
      await p.goto(APP);
      starts++;
      await p.waitForSelector('.screen--menu .game-tile', { timeout: 8000 });
      const ok = p.getByRole('dialog').getByRole('button').last();
      if (await ok.isVisible().catch(() => false)) await ok.click();
      where = `the menu, ${name}`;
      await p.getByRole('button', { name: new RegExp(`^${name}[.,]`) }).first().click({ timeout: 2500 });
      where = 'the start screen of the game';
      await p.waitForSelector('.screen:not(.screen--menu)', { timeout: 8000 });
      await p.waitForTimeout(260);
      const go = p.getByRole('button', { name: /^(Продовжити|Повернутися)/ }).first();
      if (await go.isVisible().catch(() => false)) {
        where = 'the game in progress';
        await go.click();
        resumed++;
        await p.waitForTimeout(350);
      }
      const seen = await p.evaluate(() => ({ text: (document.querySelector('.screen')?.textContent ?? '').trim().length, wide: document.documentElement.scrollWidth - innerWidth }));
      if (!seen.text) errors.push('a blank screen');
      if (seen.wide > 0) errors.push(`${seen.wide} px of sideways scrolling`);
    } catch (e) {
      errors.push(e.message.split('\n')[0]);
    }
    if (errors.length) {
      const what = data.filter(([k]) => chosen.has(k)).map(([k, v]) => `${k}=${v.slice(0, 300)}`);
      wrong.push({ id, i, where, errors: [...new Set(errors)].slice(0, 3), what });
    }
  }
  await ctx.close();
  console.log(`${id}: ${TIMES} starts with spoiled data`);
}

const queue = GAMES.filter(([id, name]) => FILTER.test(`${id} ${name}`));
await Promise.all(Array.from({ length: JOBS }, async () => { while (queue.length) await run(queue.shift()); }));
await browser.close();
for (const w of wrong.slice(0, 20)) console.log(`WRONG ${w.id} #${w.i} at ${w.where}: ${w.errors.join(' | ')}\n   ${w.what.join('\n   ')}`);
console.log(`${starts} starts, ${resumed} games in progress opened, ${wrong.length} wrong`);
process.exit(wrong.length ? 1 : 0);
