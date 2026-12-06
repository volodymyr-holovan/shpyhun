// Every built-in location on the two screens that show it in large type — the open role card
// (deal) and the reveal — at the smallest phone sizes: neither may scroll.
// Usage: npm run dev, then: node scripts/fit-check.mjs
import { chromium } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';

const dir = 'src/games/spy/content/uk';
const mods = readdirSync(dir).map((f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')));
const locs = mods.flatMap((m) => m.locations.map((l) => [l, m.name]));
const SIZES = [[320, 515], [320, 568], [360, 640]];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({ channel: 'chrome' });
let failures = 0;
for (const [w, h] of SIZES) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await page.goto('http://localhost:5173/');
  await page.waitForFunction(() => !!window.__shpyhun);
  const bad = await page.evaluate(async (locs) => {
    const { store: s, engine: e, nav: n } = window.__shpyhun;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const out = [];
    s.endGame();
    s.startGame();
    const g0 = s.game.value;
    n.resetTo({ name: 'spy/game' });
    await wait(600);
    // The open card (a civilian's: the location is on it).
    const pointer = { bubbles: true, isPrimary: true, button: 0, pointerId: 1, pointerType: 'touch' };
    // Two civilians, alternated: a new dealIdx remounts the deal on a fresh cover each time
    // (the card stays open after the release since 1.2).
    const civs = g0.players.map((_, k) => k).filter((k) => !g0.spies.includes(k));
    let flip = 0;
    for (const [loc] of locs) {
      s.setGame({ ...g0, location: loc, dealIdx: civs[flip++ % 2] });
      await wait(520); // hand-over guard
      // A tap (1.4): the card opens when the finger lifts.
      document.querySelector('.reveal-pad').dispatchEvent(new PointerEvent('pointerdown', pointer));
      await wait(40);
      document.dispatchEvent(new PointerEvent('pointerup', pointer));
      await wait(280);
      const over = document.documentElement.scrollHeight - innerHeight;
      const shown = !!document.querySelector('.role-card:not(.role-card--cover)');
      if (!shown) out.push(`card not shown: ${loc}`);
      else if (over > 1) out.push(`card +${over}px: ${loc}`);
    }
    // The reveal.
    let g = g0;
    for (let i = 0; i < g.players.length; i++) g = e.dealNext(e.recordOpen(g, g.dealIdx));
    g = e.reveal(e.startRound(g, Date.now()), Date.now());
    for (const [loc, mod] of locs) {
      s.setGame({ ...g, location: loc, moduleName: mod });
      await wait(250);
      const over = document.documentElement.scrollHeight - innerHeight;
      if (over > 1) out.push(`reveal +${over}px: ${loc}`);
    }
    return out;
  }, locs);
  failures += bad.length;
  console.log(`${w}×${h}: ${bad.length ? bad.length + ' problems' : 'all ' + locs.length + ' locations fit'}`, bad.slice(0, 10));
  await page.close();
}
await browser.close();
process.exit(failures ? 1 : 0);
