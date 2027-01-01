/**
 * Plays every game of the review page (scripts/build-review.mjs) with its bots, in a room and on one phone,
 * and reports errors, screens that never change, and Ukrainian that should have been German.
 *
 *   node scripts/review-check.mjs [room|phone] [games=spy,mafia] [sec=40] [jobs=3]
 */
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const opt = (n, d) => args.find((a) => a.startsWith(`${n}=`))?.slice(n.length + 1) ?? d;
const SEC = Number(opt('sec', 40));
const PAGE = `file:///${resolve('review-dist/Spion-auf-Deutsch/Spion-auf-Deutsch.html').replaceAll('\\', '/')}`;
const OUT = 'test-results/review';
mkdirSync(OUT, { recursive: true });
const GAMES = opt('games', 'spy,mafia,bunker,tlumach,artist,telephone,justone,codenames,balderdash').split(',');
const MODES = args.includes('room') ? ['room'] : args.includes('phone') ? ['phone'] : ['room', 'phone'];
const jobs = MODES.flatMap((m) => GAMES.map((g) => [m, g]));
const browser = await chromium.launch({ channel: 'chrome' });

async function play(mode, game) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(`${e.message} ${(e.stack ?? '').split('\n')[1] ?? ''}`.slice(0, 240)));
  p.on('console', (m) => m.type() === 'error' && !/WebSocket|ERR_/.test(m.text()) && errors.push(m.text().slice(0, 240)));
  const said = [];
  try {
    await p.goto(PAGE);
    await p.waitForFunction(() => !!window.__page);
    await p.evaluate(async ([g, room]) => {
      const P = window.__page;
      P.net.outside = false;
      P.show('play');
      const h = await P.mine.start();
      await h.load();
      h.menu();
      h.open(`${g}/home`);
      if (room) h.open(`${g}/online`);
    }, [game, mode === 'room']);
    const f = p.frameLocator('iframe[title="Dein Handy"]');
    if (mode === 'room') {
      await f.locator('#online-name').fill('Kim');
      await f.locator('.btn--primary').first().click();
      await p.waitForFunction(() => window.__page.room.value?.code, null, { timeout: 15000 });
      await p.evaluate(() => { for (let i = 0; i < 5; i++) window.__page.call(); });
      await p.waitForFunction(() => window.__page.crew.value.every((m) => m.state.value !== 'comes'), null, { timeout: 30000 }).catch(() => {});
      said.push(await p.evaluate(() => window.__page.crew.value.map((m) => m.state.value).join(' ')));
    }
    else {
      // From the home of the game into its first deal.
      for (const n of ['Neues Spiel', /^(Starten|Spiel starten|Karten austeilen|Los|Austeilen|Rollen austeilen|Steckbriefe austeilen|Weiter)/]) {
        await f.getByRole('button', { name: n }).first().click().catch((e) => said.push(`no «${n}»`));
        await p.waitForTimeout(700);
      }
    }
    await p.evaluate(() => window.__page.setHelp('all'));
    const seen = new Set();
    const foreign = new Set();
    let last = '';
    let still = 0;
    let longest = 0;
    for (let t = 0; t < SEC; t++) {
      await p.waitForTimeout(1000);
      const now = await p.evaluate(() => {
        const P = window.__page;
        const phones = [P.mine, ...P.crew.value.map((m) => m.phone)];
        return phones.map((x) => ({ screen: x.hook?.screen() ?? '?', text: x.doc?.querySelector('#app')?.innerText ?? '', aria: [...(x.doc?.querySelectorAll('[aria-label],[placeholder]') ?? [])].map((e) => `${e.getAttribute('aria-label') ?? ''} ${e.getAttribute('placeholder') ?? ''}`).join('\n'), wide: (x.doc?.documentElement.scrollWidth ?? 0) - (x.win?.innerWidth ?? 0) }));
      });
      for (const x of now) {
        seen.add(x.screen);
        if (x.wide > 1) said.push(`too wide by ${x.wide} at ${x.screen}`);
        for (const l of `${x.text}\n${x.aria}`.split('\n')) if (/[а-яіїєґ]/i.test(l)) foreign.add(l.trim().slice(0, 80));
      }
      const all = now.map((x) => x.text).join('|').replace(/\d/g, '');
      still = all === last ? still + 1 : 0;
      longest = Math.max(longest, still);
      last = all;
      if (t % 12 === 11) await p.screenshot({ path: `${OUT}/${mode}-${game}-${(t + 1) / 12}.png` });
    }
    if (foreign.size) said.push(`Ukrainian: ${[...foreign].slice(0, 12).join(' / ')}`);
    said.push(`longest still ${longest} s; screens ${[...seen].join(', ')}`);
  } catch (e) {
    said.push(`STOPPED ${String(e.message).split('\n')[0]}`);
    await p.screenshot({ path: `${OUT}/${mode}-${game}-stop.png` }).catch(() => {});
  }
  console.log(`${mode} ${game}: ${said.join('; ')}${errors.length ? `\n  ERRORS ${[...new Set(errors)].slice(0, 6).join('\n  ')}` : ''}`);
  await ctx.close();
}
await Promise.all(Array.from({ length: Number(opt('jobs', 3)) }, async () => {
  for (let j = jobs.shift(); j; j = jobs.shift()) await play(...j);
}));
await browser.close();
