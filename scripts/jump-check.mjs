// Does anything move after a tap? Every tap on the way through the app is followed frame by frame: once
// the new screen has been drawn, no box on it may change its place or size (transforms do not count:
// offset sizes are read, not the animated picture). Usage: node scripts/jump-check.mjs [url] [engine] [slowdown] [game]
import { chromium, webkit, devices } from 'playwright';

const url = process.argv[2] ?? 'http://localhost:5173/';
const engine = process.argv[3] ?? 'chrome';
const slow = Number(process.argv[4] ?? 4); // CPU slowdown (Chrome only)
const only = process.argv[5];
const desktop = engine === 'desktop';
const browser = engine === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: 'chrome' });
const ctx = await browser.newContext({ ...(desktop ? { viewport: { width: 1280, height: 800 } } : devices[engine === 'webkit' ? 'iPhone 13' : 'Pixel 7']), locale: 'uk-UA' });
const page = await ctx.newPage();
await page.addInitScript(() => {
  const boxes = () => {
    const out = [];
    const main = document.querySelector('main.screen');
    if (!main) return out;
    const at = (el) => {
      let x = 0, y = 0;
      for (let e = el; e; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; }
      return [x, y, el.offsetWidth, el.offsetHeight].join(',');
    };
    for (const el of [main, ...main.querySelectorAll('*'), ...document.querySelectorAll('.layer *')]) {
      if (!(el instanceof HTMLElement)) continue;
      out.push([el, `${el.tagName.toLowerCase()}.${(el.className || '').toString().split(' ').slice(0, 2).join('.')} ${(el.children.length ? '' : el.textContent).slice(0, 18)}`, at(el)]);
    }
    return out;
  };
  window.__watch = (ms) =>
    new Promise((res) => {
      const t0 = performance.now();
      let prev = null, prevMain = null;
      const moved = [];
      const frame = () => {
        const t = Math.round(performance.now() - t0);
        const main = document.querySelector('main.screen');
        const now = boxes();
        const map = new Map(now.map(([el, , r]) => [el, r]));
        if (prev && main === prevMain) {
          const ch = now.filter(([el, , r]) => prev.has(el) && prev.get(el) !== r);
          if (ch.length) moved.push({ t, n: ch.length, what: ch.slice(0, 3).map(([el, n, r]) => `${n} ${prev.get(el)} → ${r}`) });
        }
        prev = map; prevMain = main;
        if (t < ms) requestAnimationFrame(frame); else res({ moved, vw: innerWidth, vh: innerHeight });
      };
      requestAnimationFrame(frame);
    });
  window.addEventListener('resize', () => (window.__resizes = (window.__resizes ?? 0) + 1));
});
if (engine !== 'webkit') await (await ctx.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: slow });
await page.goto(url);
await page.locator('.game-tile--spy').waitFor();
let total = 0;
async function tap(label, loc, ms = 700) {
  const el = typeof loc === 'string' ? page.locator(loc).first() : loc.first();
  await el.waitFor({ timeout: 8000 });
  const w = page.evaluate((m) => window.__watch(m), ms);
  await el.click();
  const r = await w;
  total += r.moved.length;
  console.log(`${r.moved.length ? 'JUMP' : 'ok  '} ${label}`);
  for (const m of r.moved.slice(0, 4)) console.log(`       ${m.t} ms, ${m.n} boxes: ${m.what.join(' | ')}`);
}
const btn = (n) => page.getByRole('button', { name: n });
const back = () => tap('back', page.locator('.topbar__back, .band__start, .home__top .icon-btn').first());
for (const [id, name] of [['spy', 'Шпигун'], ['mafia', 'Мафія'], ['bunker', 'Бункер'], ['tlumach', 'Alias'], ['artist', 'Зайвий художник'], ['telephone', 'Зіпсований телефон'], ['justone', 'Just One'], ['codenames', 'Codenames'], ['balderdash', '17%'], ['fibs', 'Брехалище']]) {
  if (only && id !== only) continue;
  try {
    await tap(`${name}: menu → home`, `.game-tile--${id}`, 900);
    await tap(`${name}: online`, btn(/різних пристроїв/i)); await back();
    await tap(`${name}: rules`, btn('Правила')); await back();
    await tap(`${name}: new game`, btn('Нова гра'));
    const say = page.locator('.say').first();
    if (await say.count()) { await tap(`${name}: first sheet`, say); await tap(`${name}: close sheet`, btn('Закрити')); }
    const plus = page.locator('.stepper__btn').nth(1);
    if (await plus.count()) await tap(`${name}: plus`, plus);
    await back();
    await back();
  } catch (e) { console.log('  !', name, e.message.split('\n')[0]); await page.goto(url); }
}
console.log(`${total} jumps, ${await page.evaluate(() => window.__resizes ?? 0)} resizes`);
await browser.close();
