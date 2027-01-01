/**
 * Records where every text of the German version is seen (review/places.json): plays all games on the built
 * review page with bots, opens every sheet there is, and keeps the markup of the screens.
 *
 *   node scripts/build-review.mjs && node scripts/review-places.mjs [games=spy,core] [sec=50] [jobs=5]
 *   node scripts/review-places.mjs sweep [filter] [jobs=5]    the states of the layout sweep (scripts/sweep) too
 *   node scripts/review-places.mjs tidy       only chooses anew among the screens that are there
 *   node scripts/build-review.mjs page         puts the result into the page
 */
import { chromium } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const opt = (n, d) => args.find((a) => a.startsWith(`${n}=`))?.slice(n.length + 1) ?? d;
const SEC = Number(opt('sec', 50));
const ALL = ['core', 'spy', 'mafia', 'bunker', 'tlumach', 'artist', 'telephone', 'justone', 'codenames', 'balderdash'];
const GAMES = opt('games', ALL.join(',')).split(',');
const MODES = opt('modes', 'room,phone').split(',');
const PAGE = `file:///${resolve('review-dist/Spion-auf-Deutsch/Spion-auf-Deutsch.html').replaceAll('\\', '/')}`;
const FILE = 'review/places.json';
const MORE = { spy: ['rules', 'library', 'setup'], mafia: ['rules', 'roles', 'setup'], bunker: ['rules', 'library', 'setup'] };
const jobs = GAMES.flatMap((g) => (g === 'core' ? [['phone', 'core']] : MODES.map((m) => [m, g])));
const browser = await chromium.launch({ channel: 'chrome' });
const kept = [];

async function record(mode, game) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  p.setDefaultTimeout(10000);
  try {
    await p.goto(PAGE);
    await p.waitForFunction(() => !!window.__page);
    await p.evaluate(async ([g, online]) => {
      const P = window.__page;
      P.net.outside = false;
      P.started.tell = P.listen;
      P.show('play');
      const h = await P.mine.start();
      await h.load();
      h.menu();
      if (g !== 'core') h.open(`${g}/${online ? 'online' : 'home'}`);
      window.__snaps = [];
      setInterval(() => {
        if (window.__snaps.length > 40) return;
        for (const x of [P.mine, ...P.crew.value.map((m) => m.phone)]) {
          try {
            const s = P.snap(x);
            if (s) window.__snaps.push(s);
          } catch (e) { window.__why = String(e.stack); }
        }
      }, 120);
    }, [game, mode === 'room']);
    const f = p.frameLocator('iframe[title="Dein Handy"]');
    const takeAll = async () => kept.push(...(await p.evaluate(() => window.__snaps.splice(0))));
    if (mode === 'room') {
      await p.waitForTimeout(600);
      await f.locator('#online-name').fill('Kim');
      await f.locator('.btn--primary').first().click();
      await p.waitForFunction(() => window.__page.room.value?.code);
      await p.evaluate(() => { for (let i = 0; i < 5; i++) window.__page.call(); });
      await p.waitForTimeout(3000);
      await p.evaluate(() => window.__page.setHelp('all'));
    }
    const routes = game === 'core' ? ['menu', 'games', 'settings', 'games'] : ['home', ...(MORE[game] ?? ['rules', 'setup'])].map((r) => `${game}/${r}`);
    for (let t = 0; t < SEC; t += 2) {
      if (mode === 'phone') {
        // By turns: look round the quiet pages, then into a game, where the bot plays and we open what there is.
        const part = Math.floor((t * 10) / SEC);
        await p.evaluate(([route, play]) => {
          const P = window.__page;
          if (play) {
            if (!/\/game$/.test(P.mine.hook.screen())) P.setHelp('off');
            else P.setHelp(Math.random() < 0.7 ? 'all' : 'off');
          } else {
            P.setHelp('off');
            P.mine.hook.menu();
            P.mine.hook.open(route);
          }
        }, [routes[(t / 2) % routes.length], game !== 'core' && part >= 3]);
      } else await p.evaluate(() => window.__page.setHelp(Math.random() < 0.6 ? 'all' : 'off'));
      await p.evaluate(async ([online, g]) => {
        const P = window.__page;
        const never = online ? /Raum verlassen|Zum Raum|Spiel beenden|Beenden|Abbrechen/ : /App öffnen|Sprache/;
        for (let i = 0; i < 5; i++) {
          P.explore(P.mine, never);
          await new Promise((r) => setTimeout(r, 380));
        }
        if (!online && g !== 'core' && !P.mine.hook.screen().startsWith(g)) P.mine.hook.open(`${g}/home`);
        if (online && !P.room.value) P.mine.hook.open(`${g}/online`);
      }, [mode === 'room', game]);
      await takeAll();
    }
    const why = await p.evaluate(() => window.__why);
    if (why) console.log(`${mode} ${game}: ${why.slice(0, 300)}`);
  } catch (e) {
    console.log(`${mode} ${game} stopped: ${String(e.message).split('\n')[0]}`);
  }
  await ctx.close();
}

/** Every state of the sweep is set up in Ukrainian, as it was written, and then the app is switched to German. */
async function sweep() {
  process.env.REVIEW = '1';
  const { createServer } = await import('vite');
  const { allStates } = await import('./sweep/states.mjs');
  const server = await createServer({
    logLevel: 'error',
    define: { __REVIEW__: 'true' },
    server: { port: 5199, strictPort: true, hmr: false, watch: null },
    plugins: [{
      name: 'still-missing',
      enforce: 'pre',
      resolveId: (source, from) => (/\/content\/de\//.test(source) && from && !existsSync(resolve(from.replace(/\?.*/, ''), '..', source.replace(/\?.*/, ''))) && !/\.[cm]?[tj]s$/.test(source) && /\.txt/.test(source) ? '\0missing' : null),
      load: (id) => (id === '\0missing' ? 'export default ""' : null),
    }],
  });
  await server.listen();
  const samples = existsSync('scripts/review-samples.json') ? JSON.parse(readFileSync('scripts/review-samples.json', 'utf8')) : {};
  const filter = new RegExp(args[1] && !args[1].includes('=') ? args[1] : '');
  const { STATES } = await allStates();
  const states = STATES.filter((s) => filter.test(s.id) && !/^(fi|web)-/.test(s.id));
  const unknown = new Set();
  const failed = [];
  const N = Number(opt('jobs', 5));
  await Promise.all(Array.from({ length: N }, async (_, k) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    ctx.setDefaultTimeout(6000);
    const p = await ctx.newPage();
    const open = async () => {
      await p.goto('http://localhost:5199/', { timeout: 40000 });
      await p.waitForFunction(() => !!window.__shpyhun && !!window.__hook, null, { timeout: 40000 });
      await p.evaluate(async (s) => {
        const R = (window.__rec = await import('/review/record.ts'));
        R.useSamples(s);
        window.__me = { doc: document, win: window, hook: window.__hook };
        R.listen(window.__me);
      }, samples);
    };
    await open();
    for (const st of states.filter((_s, i) => i % N === k)) {
      try {
        if (!(await p.evaluate(() => !!window.__rec))) await open();
        await p.evaluate(() => window.__shpyhun.i18n.setLanguage('uk'));
        await p.evaluate(() => scrollTo(0, 0));
        await st.go(p);
        await p.waitForTimeout(300);
        await p.evaluate(() => window.__shpyhun.i18n.setLanguage('de'));
        await p.waitForTimeout(260);
        let s = null;
        for (let i = 0; i < 5 && !s; i++) {
          s = await p.evaluate(() => window.__rec.snap(window.__me, true));
          if (!s) await p.waitForTimeout(250);
        }
        if (s) kept.push(s);
        else failed.push(`${st.id}: no picture`);
        if (st.release) await p.mouse.up();
        await p.evaluate(() => window.__shpyhun.i18n.setLanguage('uk'));
        await st.after?.(p);
        for (let i = 0; i < 3 && (await p.evaluate(() => window.__hook.layersOpen())); i++) {
          await p.keyboard.press('Escape');
          await p.waitForTimeout(220);
        }
      } catch (e) {
        failed.push(`${st.id}: ${String(e.message).split('\n')[0].slice(0, 110)}`);
        await open().catch(() => {});
      }
    }
    for (const u of await p.evaluate(() => [...window.__rec.unknown])) unknown.add(u);
    await ctx.close();
  }));
  await server.close();
  writeFileSync('test-results/review/unknown.json', JSON.stringify([...unknown], null, 1));
  console.log(`${states.length} states, ${failed.length} failed, ${unknown.size} Ukrainian texts without German`);
  for (const f of failed.slice(0, 30)) console.log('  ', f);
}
if (args[0] === 'sweep') await sweep();
else if (args[0] !== 'tidy')
  await Promise.all(Array.from({ length: Number(opt('jobs', 5)) }, async () => {
    for (let j = jobs.shift(); j; j = jobs.shift()) await record(...j);
  }));

// Everything that was ever recorded stays in the pool (not in git); the page gets a choice of it.
const POOL = 'review-dist/pool.json';
/** The dev server names the pictures, the page has them inside. */
const TYPE = { webp: 'image/webp', png: 'image/png', svg: 'image/svg+xml', jpg: 'image/jpeg' };
const withPictures = (h) => h.replace(/src="\/(src\/[^"?]+\.(\w+))[^"]*"/g, (all, f, ext) => (existsSync(f) ? `src="data:${TYPE[ext]};base64,${readFileSync(f).toString('base64')}"` : all));
const all = [...(existsSync(POOL) && !args.includes('anew') ? JSON.parse(readFileSync(POOL, 'utf8')) : []), ...kept.map((s) => ({ ...s, h: withPictures(s.h) }))];
writeFileSync(POOL, JSON.stringify(all));
/** Three screens for every text, as few screens as do it. */
const OFTEN = 3;
const times = new Map();
/** What can be read there: not what lies under an open sheet. */
const names = (s) => {
  const top = s.h.lastIndexOf('class="layer');
  return [...new Set(s.m.filter((_m, n) => top < 0 || Math.max(s.h.indexOf(`<!--t${n}-->`), s.h.search(new RegExp(`data-t="[^"]*:${n}[",]`))) > top).map((m) => m[0]))];
};
const pool = all.map((s) => ({ s, names: names(s) }));
const chosen = [];
for (;;) {
  let best = null;
  let most = 0;
  for (const x of pool) {
    if (x.used) continue;
    const worth = x.names.reduce((n, k) => n + (k.startsWith('#') ? 0.5 : 1) * ({ 0: 20, 1: 2, 2: 1 }[times.get(k) ?? 0] ?? 0), 0);
    if (worth > most) [best, most] = [x, worth];
  }
  if (!best || most < 5) break;
  best.used = true;
  chosen.push(best.s);
  for (const k of best.names) times.set(k, (times.get(k) ?? 0) + 1);
}
const stock = new Map();
const put = (x) => `\u0001${stock.get(x) ?? (stock.set(x, stock.size), stock.size - 1)}\u0001`;
const screens = chosen.map((s) => ({
  ...s,
  h: s.h.replace(/<svg[^>]*>(?:(?!<svg)[\s\S])*?<\/svg>/g, (x) => (x.length > 200 && !x.includes('<!--t') ? put(x) : x)).replace(/data:(?:image|font)\/[^"')]{200,}/g, put),
}));
writeFileSync(FILE, JSON.stringify({ screens, svg: [...stock.keys()] }));
const keys = [...times.keys()].filter((k) => !k.startsWith('#'));
console.log(`${kept.length} recorded, ${screens.length} kept, ${keys.length} messages, ${(readFileSync(FILE).length / 1e6).toFixed(1)} MB`);
await browser.close();
