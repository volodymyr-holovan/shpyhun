// Every built-in location on the two screens that show it in large type — the open role card
// (deal) and the reveal — at the smallest phone sizes: neither may scroll.
// «Бункер» (docs/concepts/09-bunker.md §9.1, §10.3): a worst-case dossier (32-character traits of the
// widest letters, the longest «Вік і тіло») in the deal, the re-check, the picker, the exclusion and
// the public card (1 and 2 reveals), then every built-in item on the public card and every
// catastrophe on the briefing: nothing may scroll, every value of a dossier must fit its row.
// «Схоже слово» (docs/concepts/14-near-word.md): every word on the card and every pair at the end, both
// ways round, in one size of letters.
// Usage: npm run dev, then: node scripts/fit-check.mjs [spy|bunker|tlumach|artist|telephone|justone|codenames|balderdash|fibs] [http://localhost:5173/]
import { chromium } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { NEAR_PAIRS } from '../src/games/spy/content/uk/near.ts';

const dir = 'src/games/spy/content/uk';
const mods = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')));
const locs = mods.flatMap((m) => m.locations.map((l) => [l, m.name]));
const SIZES = [[320, 515], [320, 568], [360, 640]];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const ONLY = process.argv[2] ?? '';
const BASE = process.argv[3] ?? 'http://localhost:5173/';
const browser = await chromium.launch({ channel: 'chrome' });
let failures = 0;
/** Run the jobs a few pages at a time: each has its own page, so they cannot disturb one another. */
async function pool(jobs, run, width = 9) {
  const queue = [...jobs];
  await Promise.all(Array.from({ length: Math.min(width, queue.length) }, async () => {
    for (let job = queue.shift(); job; job = queue.shift()) await run(job);
  }));
}

/** The page's timers and its clock run eight times faster: the pauses between the players are real waiting otherwise. */
const fastClock = () => {
  const now = performance.now.bind(performance);
  const later = window.setTimeout.bind(window);
  performance.now = () => now() * 8;
  window.setTimeout = (f, ms = 0, ...rest) => later(f, ms / 8, ...rest);
};
/** On the page: a pause by its own clock, then two frames, so what it shows is drawn. */
const WAIT = `window.wait = (ms) => new Promise((r) => setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(() => r())), ms));`;

const PARTS = 3;
const found = new Map(SIZES.map(([w, h]) => [`${w}×${h}`, []]));
const spyJobs = ONLY && ONLY !== 'spy' ? [] : SIZES.flatMap(([w, h]) => Array.from({ length: PARTS }, (_, k) => ({ w, h, locs: locs.filter((_l, i) => i % PARTS === k) })));
await pool(spyJobs, async ({ w, h, locs: part }) => {
  const page = await browser.newPage({ locale: 'uk-UA', viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await page.addInitScript(fastClock);
  await page.addInitScript(WAIT);
  await page.goto(BASE);
  await page.waitForFunction(() => !!window.__shpyhun);
  const bad = await page.evaluate(async (locs) => {
    const { store: s, engine: e, nav: n } = window.__shpyhun;
    const { wait } = window;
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
      await wait(960); // hand-over guard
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
      await wait(80);
      const over = document.documentElement.scrollHeight - innerHeight;
      if (over > 1) out.push(`reveal +${over}px: ${loc}`);
    }
    return out;
  }, part);
  found.get(`${w}×${h}`).push(...bad);
  await page.close();
});
if (spyJobs.length) for (const [size, bad] of found) {
  failures += bad.length;
  console.log(`${size}: ${bad.length ? bad.length + ' problems' : 'all ' + locs.length + ' locations fit'}`, bad.slice(0, 10));
}

/* ─────────────────────────── «Схоже слово» ─────────────────────────── */

await pool(ONLY && ONLY !== 'spy' ? [] : SIZES.flatMap((z) => [0, 1].map((k) => [...z, k])), async ([w, h, side]) => {
  const page = await browser.newPage({ locale: 'uk-UA', viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await page.addInitScript(fastClock);
  await page.addInitScript(WAIT);
  await page.goto(BASE);
  await page.waitForFunction(() => !!window.__shpyhun);
  // Half of the pairs' words on the card, and all the pairs at the end with the spy on this side.
  const pairs = NEAR_PAIRS.map((p) => (side ? [p[1], p[0]] : [p[0], p[1]]));
  const bad = await page.evaluate(async (pairs) => {
    const { store: s, engine: e, nav: n } = window.__shpyhun;
    const { wait } = window;
    const out = [];
    const sizes = new Set();
    const cut = (sel) => [...document.querySelectorAll(sel)].some((el) => el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > innerWidth);
    s.endGame();
    s.patchSetup({ mode: 'near', count: 5, useNames: false });
    s.startGame();
    const g0 = s.game.value;
    n.resetTo({ name: 'spy/game' });
    await wait(600);
    const pointer = { bubbles: true, isPrimary: true, button: 0, pointerId: 1, pointerType: 'touch' };
    const civs = g0.players.map((_, k) => k).filter((k) => !g0.spies.includes(k));
    let flip = 0;
    for (const [word, near] of pairs) {
      s.setGame({ ...g0, location: word, near, dealIdx: civs[flip++ % 2] });
      await wait(960); // hand-over guard
      document.querySelector('.reveal-pad').dispatchEvent(new PointerEvent('pointerdown', pointer));
      await wait(40);
      document.dispatchEvent(new PointerEvent('pointerup', pointer));
      await wait(280);
      const title = document.querySelector('.role-card:not(.role-card--cover) .role-card__title');
      if (!title) { out.push(`card not shown: ${word}`); continue; }
      sizes.add(getComputedStyle(title).fontSize);
      if (document.documentElement.scrollHeight - innerHeight > 1 || cut('.role-card__title')) out.push(`card: ${word}`);
    }
    if (sizes.size !== 1) out.push(`the card's letters differ: ${[...sizes].join(', ')}`);
    let g = g0;
    for (let i = 0; i < g.players.length; i++) g = e.dealNext(e.recordOpen(g, g.dealIdx));
    g = e.reveal(e.startRound(g, Date.now()), Date.now());
    for (const [word, near] of pairs) {
      s.setGame({ ...g, location: word, near });
      await wait(80);
      if (document.documentElement.scrollHeight - innerHeight > 1 || cut('.answer__what, .answer__set, .answer__place, .answer__names')) out.push(`end: ${word} / ${near}`);
    }
    s.patchSetup({ mode: 'words' });
    return out;
  }, pairs);
  failures += bad.length;
  console.log(`similar word ${w}×${h}, side ${side + 1}: ${bad.length ? bad.length + ' problems' : `all ${pairs.length} pairs fit`}`, bad.slice(0, 10));
  await page.close();
});

/* ─────────────────────────── «Бункер» ─────────────────────────── */

const bdir = 'src/games/bunker/content/uk';
const bmods = readdirSync(bdir).map((f) => JSON.parse(readFileSync(`${bdir}/${f}`, 'utf8')));
const TRAIT_CATS = ['profession', 'body', 'health', 'hobby', 'baggage', 'fact'];
/** Every form of every built-in trait, with its category index. */
const items = bmods.flatMap((m) => TRAIT_CATS.flatMap((c, ci) => (m[c] ?? []).flatMap((x) => [x.t, x.m, x.f].filter(Boolean).map((t) => [ci, t]))));
const cats = bmods.flatMap((m) => m.catastrophe ?? []);
// The widest Cyrillic letters, in words a real trait could have (32 characters, the hard cap).
const WIDE = 'Щжшюмщж шюмщжшю мщжшюмщ жшюмщжш';
const WIDE_BODY = 'Чоловік, 18 років, щжшюмщжш шюмщжшюмщ'; // the longest «Вік і тіло»: sex, age, a 20-char detail

await pool(ONLY && ONLY !== 'bunker' ? [] : SIZES, async ([w, h]) => {
  const page = await browser.newPage({ locale: 'uk-UA', viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await page.addInitScript(fastClock);
  await page.addInitScript(WAIT);
  await page.goto(BASE);
  await page.waitForFunction(() => !!window.__shpyhun?.bstore);
  const bad = await page.evaluate(
    async ([WIDE, WIDE_BODY, items, cats]) => {
      const { bstore: st, bengine: e, boffline: o, nav: n } = window.__shpyhun;
      const { wait } = window;
      const out = [];
      const tap = async () => {
        await wait(950); // the hand-over guard
        const pad = document.querySelector('.reveal-pad');
        if (!pad) return false;
        const r = pad.getBoundingClientRect();
        const at = { bubbles: true, isPrimary: true, button: 0, pointerId: 1, pointerType: 'touch', clientX: r.x + 10, clientY: r.y + 10 };
        pad.dispatchEvent(new PointerEvent('pointerdown', at));
        await wait(30);
        document.dispatchEvent(new PointerEvent('pointerup', at));
        await wait(260);
        return true;
      };
      const scroll = () => document.documentElement.scrollHeight - innerHeight;
      /** Every value of a dossier fits its row, and is still read at arm's length. */
      const rowsFit = (where, min) => {
        for (const el of document.querySelectorAll('.bk-prof, .bk-body-line, .bk-trait')) {
          const value = el.querySelector('dd, .bk-pick__value') ?? el;
          const size = parseFloat(getComputedStyle(value).fontSize);
          if (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1) out.push(`${where}: overflows its row: ${value.textContent}`);
          else if (size < min) out.push(`${where}: only ${size}px: ${value.textContent}`);
        }
        for (const v of document.querySelectorAll('.bk-pick__value')) if (v.offsetHeight > v.closest('.bk-pick').clientHeight - 6) out.push(`${where}: a value is cut: ${v.textContent}`);
        for (const el of document.querySelectorAll('.bk-dossier, .bk-card')) if (el.scrollHeight > el.clientHeight + 1) out.push(`${where}: the card is ${el.scrollHeight - el.clientHeight}px too long`);
      };
      const check = (where, min = 15) => {
        const over = scroll();
        if (over > 1) out.push(`${where} +${over}px`);
        rowsFit(where, min);
      };
      /** Every built-in item in the open dossier or picker of `seat`: inside its row, no word broken. */
      const itemsFit = async (where, box, seat) => {
        const by = [0, 1, 2, 3, 4, 5].map((c) => items.filter(([ci]) => ci === c).map(([, x]) => x));
        const base = st.play.value;
        let low = 99;
        for (let k = 0; k < Math.max(...by.map((l) => l.length)); k++) {
          const row = by.map((l, c) => (c === 1 ? 'Чоловік, 88 років, ' : '') + l[k % l.length]);
          st.play.value = { ...base, game: { ...base.game, d: base.game.d.map((x, i) => (i === seat ? row : x)) } };
          await wait(50);
          const el = document.querySelector(box);
          if (!el) return out.push(`${where}: gone`);
          if (!el.classList.contains('is-whole')) out.push(`${where}: a word is broken: ${row.join(' / ')}`);
          low = Math.min(low, ...[...el.querySelectorAll('dd, .bk-pick__value')].map((v) => parseFloat(getComputedStyle(v).fontSize)));
          rowsFit(where, 14);
        }
        sizes.push(`${where} ${low.toFixed(1)}px`);
      };
      const sizes = [];
      /** The worst case in every row of seat 0's dossier. */
      const worst = (s) => ({ ...s, game: { ...s.game, d: s.game.d.map((row, i) => (i === 0 ? [WIDE, WIDE_BODY, WIDE, WIDE, WIDE, WIDE] : row)) } });
      const fresh = async (count, plan) => {
        await st.loadBuiltins();
        st.endGame();
        st.patchSetup({ count, plan, names: undefined, speech: 0, discussion: 0 });
        return st.newGame();
      };
      const show = async (s) => {
        // Leave the game screen first, so nothing of the previous view (a re-check, a sheet) stays up.
        n.resetTo({ name: 'bunker/home' });
        await wait(60);
        st.play.value = s;
        n.navigate({ name: 'bunker/game' });
        await wait(300);
      };
      const G = (s, f) => ({ ...s, game: f(s.game) });
      const dealAll = (s) => {
        s = G(s, e.startDeal);
        for (let i = 0; i < s.game.n; i++) s = o.dealPass(o.dealOpen(s));
        return s;
      };
      const circle = (s) => {
        s = o.circleStart(s);
        for (let k = 0; s.game.phase === 'turn' && k < 40; k++) {
          if (s.game.round > 1 && e.revealsDue(s.game, s.game.turn) > 0) s = o.turnCommit(o.turnOpen(s), e.hiddenCats(s.game, s.game.turn).slice(0, e.revealsDue(s.game, s.game.turn)));
          s = o.turnNext(s);
        }
        return s;
      };

      // The deal: seat 0's open dossier.
      let s = worst(await fresh(8, 'full'));
      await show(G(s, e.startDeal));
      if (!(await tap())) out.push('deal: no pad');
      if (!document.querySelector('.bk-dossier')) out.push('deal: dossier not shown');
      check('deal');
      await itemsFit('dossier', '.bk-dossier', 0);
      // The re-check of seat 0 from the discussion.
      s = worst(circle(dealAll(await fresh(8, 'full'))));
      await show(s);
      await wait(950); // the buttons of a new screen sleep for a moment
      [...document.querySelectorAll('.dock button')].find((b) => b.textContent.includes('Моє досьє'))?.click();
      await wait(350);
      document.querySelector('.sheet .pick')?.click();
      await wait(350);
      await tap();
      if (!document.querySelector('.bk-dossier')) out.push('re-check: dossier not shown');
      check('re-check');
      // The picker: round 2 (full game), the first speaker is seat 1; make seat 1 the worst case.
      s = G(circle(dealAll(await fresh(8, 'full'))), e.nextRound);
      s = o.circleStart(s);
      const sp = s.game.turn;
      s = { ...s, game: { ...s.game, d: s.game.d.map((row, i) => (i === sp ? [WIDE, WIDE_BODY, WIDE, WIDE, WIDE, WIDE] : row)) } };
      await show(s);
      await tap();
      if (!document.querySelector('.bk-picker')) out.push('picker: not shown');
      check('picker');
      await itemsFit('picker', '.bk-picker', sp);
      // The public card with one reveal (full game, round 2) and with two (quick game, round 2).
      for (const [plan, label] of [['full', 'public 1'], ['quick', 'public 2']]) {
        s = G(circle(dealAll(await fresh(plan === 'quick' ? 6 : 8, plan))), e.nextRound);
        s = o.circleStart(s);
        const t = s.game.turn;
        s = { ...s, game: { ...s.game, d: s.game.d.map((row, i) => (i === t ? [WIDE, WIDE_BODY, WIDE, WIDE, WIDE, WIDE] : row)) } };
        s = o.turnCommit(o.turnOpen(s), e.hiddenCats(s.game, t).slice(0, e.revealsDue(s.game, t)));
        await show(s);
        check(label);
        for (const f of document.querySelectorAll('.bk-public .fit')) {
          const box = f.parentElement;
          if (f.scrollWidth > box.clientWidth + 1 || f.scrollHeight > box.clientHeight + 1) out.push(`${label}: hero overflows`);
        }
      }
      // The exclusion: seat 0's dossier, all open.
      s = worst(G(circle(G(circle(dealAll(await fresh(6, 'quick'))), e.nextRound)), e.openVote));
      s = G(s, (g) => e.settle(e.exclude(g, 0)));
      await show(s);
      if (!document.querySelector('.bk-opened')) out.push('exclusion: not shown');
      // The whole dossier under a name: at 320 × 515 the widest letters may go down to 12 px.
      check('exclusion', innerHeight >= 560 ? 14 : 12);

      // Every built-in item on the public card (one reveal, full game round 2).
      s = G(circle(dealAll(await fresh(8, 'full'))), e.nextRound);
      s = o.circleStart(s);
      const t = s.game.turn;
      const base = o.turnCommit(o.turnOpen(s), [2]);
      await show(base);
      for (const [ci, text] of items) {
        const shown = base.game.shown.map((row, i) => (i === t ? row.map((r, c) => (c === ci ? base.game.round : c === 0 ? 1 : 0)) : row));
        const d = base.game.d.map((row, i) => (i === t ? row.map((x, c) => (c === ci ? text : x)) : row));
        st.play.value = { ...base, game: { ...base.game, d, shown } };
        await wait(60);
        const f = document.querySelector('.bk-public .bk-open__value .fit');
        if (!f) {
          out.push(`public: no hero for ${text}`);
          continue;
        }
        const box = f.parentElement;
        const size = parseFloat(getComputedStyle(f).fontSize);
        if (f.scrollWidth > box.clientWidth + 1 || f.scrollHeight > box.clientHeight + 1) out.push(`public card overflows: ${text}`);
        else if (size < 28) out.push(`public card below 28 px: ${text}`);
        if (scroll() > 1) out.push(`public card +${scroll()}px: ${text}`);
      }
      // Every catastrophe on the briefing.
      s = await fresh(16, 'full');
      await show(s);
      for (const c of cats) {
        st.play.value = { ...s, game: { ...s.game, cat: { title: c.title, text: c.text, years: c.years ?? 1 } } };
        await wait(60);
        if (scroll() > 1) out.push(`briefing +${scroll()}px: ${c.title}`);
      }
      st.endGame();
      console.log(`smallest built-in text: ${sizes.join(', ')}`);
      return out;
    },
    [WIDE, WIDE_BODY, items, cats],
  );
  failures += bad.length;
  console.log(`bunker ${w}×${h}: ${bad.length ? bad.length + ' problems' : `worst case and all ${items.length} items, ${cats.length} catastrophes fit`}`, bad.slice(0, 12));
  await page.close();
});

/* ─────────────────────────── «Alias»: the widest words, alone and over six team buttons ─────────────────────────── */

const allWords = ['easy', 'normal', 'hard'].flatMap((l) => readFileSync(`src/games/tlumach/content/uk/words-${l}.txt`, 'utf8').trimEnd().split('\n'));
await Promise.all(
  (ONLY && ONLY !== 'tlumach' ? [] : SIZES).map(async ([w, h]) => {
    const page = await browser.newPage({ locale: 'uk-UA', viewport: { width: w, height: h } });
    await page.goto(BASE);
    await page.waitForFunction(() => window.__shpyhun?.tstore, null, { timeout: 15000 });
    const [bad, checked] = await page.evaluate(async (all) => {
      const { tstore: st, tengine: e, nav: n } = window.__shpyhun;
      // The size of a word follows from its widest token and its whole length: the extremes of both stand
      // for the rest of the twenty thousand, with every hundredth word on top.
      await document.fonts.ready;
      const pen = document.createElement('canvas').getContext('2d');
      pen.font = '800 100px "Alegreya Sans", sans-serif';
      const wide = (s) => pen.measureText(s).width;
      const top = (by) => all.map((w) => [by(w), w]).sort((a, b) => b[0] - a[0]).slice(0, 120).map((x) => x[1]);
      const words = [...new Set([...top((w) => Math.max(...w.split(' ').map(wide))), ...top(wide), ...top((w) => w.split(' ').length * 1e5 + wide(w)), ...all.filter((_, i) => i % 100 === 0)])];
      // Preact renders in a microtask or a short timeout: wait until the word is really on screen.
      const shown = async (word) => {
        for (let i = 0; i < 40; i++) {
          const el = document.querySelector('.tl-word .fit');
          if (el && el.textContent === word) return el;
          await new Promise((r) => setTimeout(r, 0));
        }
        return null;
      };
      const out = [];
      await st.loadWords();
      const teams = ['Восьминоги', 'Команда Олени', 'Їжаки', 'Вареники', 'Метелики', 'Пінгвіни'];
      const cfg = { sec: 90, target: 30, penalty: true, lastWord: 'all', levels: ['easy'] };
      const turn = e.start(e.createGame(teams, cfg, 0), () => 'слово');
      const last = e.timeUp(turn, 5000);
      n.resetTo({ name: 'tlumach/home' });
      for (const [name, g] of [['turn', turn], ['last', last]]) {
        for (const word of words) {
          st.play.value = { ...g, turn: { ...g.turn, cur: word } };
          st.syncClock();
          if (n.route.value.name !== 'tlumach/game') n.navigate({ name: 'tlumach/game' });
          const el = await shown(word);
          if (!el) {
            out.push(`${name}: not shown: ${word}`);
            continue;
          }
          const box = el.parentElement;
          const size = parseFloat(getComputedStyle(el).fontSize);
          if (el.scrollWidth > box.clientWidth + 1 || el.scrollHeight > box.clientHeight + 1) out.push(`${name}: overflows: ${word}`);
          else if (size < 38) out.push(`${name}: only ${size}px: ${word}`);
          if (document.documentElement.scrollHeight > innerHeight + 1) out.push(`${name}: scrolls: ${word}`);
        }
      }
      st.endGame();
      return [out, words.length];
    }, allWords);
    failures += bad.length;
    console.log(`tlumach ${w}×${h}: ${bad.length ? bad.length + ' problems' : `the ${checked} widest words fit`}`, bad.slice(0, 12));
    await page.close();
  }),
);

/* ─────────────────────────── «Зайвий художник»: every subject on the card and among the answers ─────────────────────────── */

const themes = JSON.parse(readFileSync('src/games/artist/content/uk/themes.json', 'utf8'));
const subjects = themes.flatMap((t) => t.words.map((word) => ({ word, theme: t.name, texts: t.words })));
await pool(ONLY && ONLY !== 'artist' ? [] : SIZES.flatMap((s) => [0, 1].map((k) => [...s, k])), async ([w, h, half]) => {
  const page = await browser.newPage({ locale: 'uk-UA', viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await page.addInitScript(fastClock);
  await page.addInitScript(WAIT);
  await page.goto(BASE);
  await page.waitForFunction(() => window.__shpyhun?.astore, null, { timeout: 15000 });
  const mine = subjects.filter((_, i) => i % 2 === half);
  const bad = await page.evaluate(async (subjects) => {
    const { astore: st, aengine: e, nav: n } = window.__shpyhun;
    const { wait } = window;
    const out = [];
    const fits = (name, el, word) => {
      if (!el) out.push(`${name}: not shown: ${word}`);
      else if (el.scrollWidth > el.clientWidth + 1) out.push(`${name}: clipped: ${word}`);
      if (document.documentElement.scrollHeight > innerHeight + 1) out.push(`${name}: scrolls: ${word}`);
    };
    const players = ['Оля', 'Тарас', 'Олександра Вікторівна', 'Максим', 'Соломія'];
    const themes = [{ id: 'x', name: subjects[0].theme, words: subjects[0].texts }];
    const deal = { ...e.createGame({ players, odd: 1, laps: 2, themes }, e.EMPTY_HISTORY, Date.now()).game, odd: [4], first: 0 };
    let vote = deal;
    while (vote.phase === 'deal') vote = e.dealNext(e.recordOpen(vote, vote.dealIdx));
    while (vote.phase === 'draw') vote = e.addLine(vote, [100, 100, 900, 900]);
    vote = e.callVote(vote);
    const pointer = { bubbles: true, isPrimary: true, button: 0, pointerId: 1, pointerType: 'touch' };
    n.resetTo({ name: 'artist/home' });
    let flip = 0;
    for (const x of subjects) {
      st.game.value = { ...deal, ...x, dealIdx: flip++ % 2 }; // another seat: a fresh cover
      if (n.route.value.name !== 'artist/game') n.navigate({ name: 'artist/game' });
      await wait(960); // hand-over guard
      document.querySelector('.reveal-pad').dispatchEvent(new PointerEvent('pointerdown', pointer));
      await wait(40);
      document.dispatchEvent(new PointerEvent('pointerup', pointer));
      await wait(280);
      fits('card', document.querySelector('.role-card:not(.role-card--cover) .role-card__title'), x.word);
      if ((document.querySelector('.role-card__title')?.textContent ?? '') !== x.word) out.push(`card: another word than ${x.word}`);
    }
    for (const x of subjects) {
      st.game.value = e.openAnswer({ ...vote, ...x }, 'word');
      await wait(80);
      fits('answer', document.querySelector('.answer__place'), x.word);
    }
    st.endGame();
    return out;
  }, mine);
  failures += bad.length;
  console.log(`artist ${w}×${h}, half ${half + 1}: ${bad.length ? bad.length + ' problems' : `all ${mine.length} subjects fit`}`, bad.slice(0, 12));
  await page.close();
});

/* ─────────────────────────── «Зіпсований телефон»: every task over the sheet, in the show and at the end ─────────────────────────── */

const parts = JSON.parse(readFileSync('src/games/telephone/content/uk/tasks.json', 'utf8'));
const longest = (xs) => [...xs].sort((a, b) => b.length - a.length)[0];
const tasks = [...parts.who.map((w) => `${w} ${longest(parts.what)}`), ...parts.what.map((w) => `${longest(parts.who)} ${w}`)];
await pool(ONLY && ONLY !== 'telephone' ? [] : SIZES, async ([w, h]) => {
  const page = await browser.newPage({ locale: 'uk-UA', viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await page.addInitScript(fastClock);
  await page.addInitScript(WAIT);
  await page.goto(BASE);
  await page.waitForFunction(() => window.__shpyhun?.pstore, null, { timeout: 15000 });
  const bad = await page.evaluate(async (tasks) => {
    const { pstore: st, pchain: e, nav: n } = window.__shpyhun;
    const { wait } = window;
    const out = [];
    const fits = (name, task) => {
      const slips = [...document.querySelectorAll('.tel-slip__text')];
      if (!slips.some((x) => x.textContent.replace(/\s/g, ' ') === task)) out.push(`${name}: not shown: ${task}`);
      for (const x of slips) if (x.scrollHeight > x.clientHeight + 1 || x.scrollWidth > x.clientWidth + 1) out.push(`${name}: clipped: ${x.textContent}`);
      if (document.documentElement.scrollHeight > innerHeight + 1) out.push(`${name}: scrolls: ${task}`);
    };
    const game = e.createGame({ players: ['Оля', 'Тарас', 'Олександра Вікторівна'], first: 0, sec: 90, task: { text: tasks[0], at: [0, 0] } }, Date.now(), 't1');
    const pointer = { bubbles: true, isPrimary: true, button: 0, pointerId: 1, pointerType: 'touch' };
    n.resetTo({ name: 'telephone/home' });
    st.game.value = game;
    n.navigate({ name: 'telephone/game' });
    await wait(960); // hand-over guard
    document.querySelector('.reveal-pad').dispatchEvent(new PointerEvent('pointerdown', pointer));
    await wait(40);
    document.dispatchEvent(new PointerEvent('pointerup', pointer));
    await wait(280);
    for (const task of tasks) {
      st.game.value = { ...game, task };
      await wait(40);
      fits('to draw', task);
    }
    let done = game;
    while (done.phase === 'turn') done = e.passOn(done, e.nextKind(done.links) === 'draw' ? 'AABAB.' : tasks[0]);
    let end = done;
    while (end.phase !== 'end') end = e.showNext(end);
    const first = e.showNext(done);
    for (const [name, g] of [['the show', first], ['the end', end]])
      for (const task of tasks) {
        st.game.value = { ...g, task };
        await wait(40);
        fits(name, task);
      }
    st.endGame();
    return out;
  }, tasks);
  failures += bad.length;
  console.log(`telephone ${w}×${h}: ${bad.length ? bad.length + ' problems' : `all ${tasks.length} tasks fit`}`, bad.slice(0, 12));
  await page.close();
});

/* ─────────────────────────── «Just One», «Codenames», «17%», «Брехалище»: every word where it stands largest ─────────────────────────── */

const linesOf = (path) => readFileSync(path, 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
/** The facts most likely not to fit: the longest ones and those with the longest words. */
const hardest = (facts) => {
  const word = (l) => Math.max(...l.split(' | ').slice(0, 2).join(' ').split(/[\s-]+/).map((w) => w.length));
  const first = (by, n) => [...new Set(facts)].sort((a, b) => by(b) - by(a)).slice(0, n);
  return [...new Set([...first((l) => l.split(' | ').slice(0, 2).join('').length, 200), ...first(word, 200)])];
};
const FACTS = 'src/games/fibs/content/uk/';
const TABLES = {
  justone: { hook: 'jstore', words: linesOf('src/games/justone/content/uk/words.txt') },
  codenames: { hook: 'cstore', words: linesOf('src/games/codenames/content/uk/words.txt') },
  balderdash: { hook: 'wstore', words: linesOf('src/games/balderdash/content/uk/words.txt') },
  fibs: { hook: 'fstore', words: hardest(readdirSync(FACTS).flatMap((f) => linesOf(FACTS + f))) },
};
await pool(Object.keys(TABLES).filter((g) => !ONLY || ONLY === g).flatMap((g) => SIZES.map((s) => [g, ...s])), async ([game, w, h]) => {
  const { hook, words } = TABLES[game];
  const page = await browser.newPage({ locale: 'uk-UA', viewport: { width: w, height: h }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  await page.addInitScript(fastClock);
  await page.addInitScript(WAIT);
  await page.goto(BASE);
  await page.waitForFunction((k) => window.__shpyhun?.[k], hook, { timeout: 15000 });
  const bad = await page.evaluate(async ([game, words]) => {
    const H = window.__shpyhun, { wait } = window, n = H.nav, out = [];
    /** Broken in the middle of a word, cut off, or wider than the page. */
    const look = (where, text) => {
      if (document.documentElement.scrollWidth > innerWidth) out.push(`${where}: wider than the page: ${text}`);
      const walk = document.createTreeWalker(document.querySelector('.screen'), NodeFilter.SHOW_TEXT);
      let seen = false;
      for (let node = walk.nextNode(); node; node = walk.nextNode()) {
        const at = node.data.indexOf(text);
        if (at < 0) continue;
        seen = true;
        for (const m of text.matchAll(/[^\s-]+/g)) {
          const r = document.createRange();
          r.setStart(node, at + m.index);
          r.setEnd(node, at + m.index + m[0].length);
          const rows = new Set([...r.getClientRects()].map((x) => Math.round(x.top)));
          if (rows.size > 1) out.push(`${where}: broken: ${m[0]}`);
          const b = r.getBoundingClientRect();
          if (b.left < 0 || b.right > innerWidth) out.push(`${where}: over the edge: ${m[0]}`);
        }
        const el = node.parentElement;
        if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible') out.push(`${where}: clipped: ${text}`);
      }
      if (!seen) out.push(`${where}: not shown: ${text}`);
    };
    const five = ['Оля', 'Тарас', 'Ліза', 'Максим', 'Соломія'];
    const about = { v: 1, id: 't1', createdAt: Date.now() };
    const put = async (st, id, game, ms) => {
      n.resetTo({ name: `${id}/home` });
      await wait(30);
      st.kit.begin(game);
      n.navigate({ name: `${id}/game` });
      await wait(ms);
    };
    if (game === 'justone') {
      const { jstore: st, jgame: e } = H;
      let g = { ...about, players: five, ...e.createRound({ n: 5, first: 0, total: 7, pack: Array.from({ length: 11 }, (_, i) => ({ text: words[i], at: i })) }) };
      while (g.phase === 'write') g = e.write(g, e.writerNow(g), [`підказка${g.given.length}`]);
      g = e.openWord(e.toGuess(g));
      await put(st, 'justone', g, 600);
      for (const text of words) {
        st.game.value = { ...g, pack: g.pack.map((x) => ({ ...x, text })) };
        await wait(30);
        look('the answer', text);
      }
    } else if (game === 'codenames') {
      const { cstore: st, cgame: e, cwords } = H;
      const deck = { size: words.length, bits: new Uint8Array((words.length + 7) >> 3), used: 0, recent: [] };
      for (let i = 0; i < 60; i++) {
        // Every word once before any comes back.
        const cards = cwords.drawBoard(words, deck, 0);
        for (const c of cards) (deck.bits[c.at >> 3] |= 1 << (c.at & 7)), deck.used++;
        if (deck.used > words.length - 60) deck.bits.fill(0), (deck.used = 0);
        const g = e.clue({ ...about, time: 0, since: 0, ...e.createRound({ first: 0, cards }) }, 2);
        if (!i) await put(st, 'codenames', g, 600);
        else st.game.value = g;
        await wait(40);
        for (const c of cards) look('the board', c.text);
        const small = Math.min(...[...document.querySelectorAll('.cn-place button, .cn-place')].map((b) => parseFloat(getComputedStyle(b).fontSize)));
        if (small < 12) out.push(`the board: letters of ${small} px`);
      }
    } else if (game === 'fibs') {
      const { fstore: st, fgame: e } = H;
      const facts = words.map((l, at) => {
        const [text, answer, , lies] = l.split(' | ');
        return { cat: 'animals', at, of: words.length, text, answer, also: [], lies: lies.split('; ') };
      });
      /** These pages must not scroll. */
      const fits = (where, text) => {
        for (const el of document.querySelectorAll('.screen, .screen *')) if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return out.push(`${where}: scrolls: ${text}`);
      };
      const start = e.pick({ ...about, players: five, ...e.createRound({ n: 5, first: 0, circles: 1, mix: 5 }) }, facts[0]);
      let end = e.toWrite(start);
      while (end.phase === 'write') end = e.write(end, e.writerNow(end), `вигадка номер ${e.writerNow(end)}`);
      end = e.toVote(end);
      while (e.voterNow(end) >= 0) end = e.vote(end, e.voterNow(end), end.lines.findIndex((l) => !l.by.includes(e.voterNow(end))));
      end = e.toOpen(end);
      while (e.openingNow(end).at !== 'real') end = e.reveal(end);
      for (const [where, g] of [['the fact', start], ['the truth', end]]) {
        await put(st, 'fibs', g, 600);
        for (const f of facts) {
          st.game.value = { ...g, fact: f, lines: g.lines.map((l) => (l.of === e.TRUTH ? { ...l, text: f.answer } : l)) };
          await wait(16);
          for (const part of f.text.split('___').map((x) => x.trim()).filter(Boolean)) look(where, part);
          if (where === 'the truth') look(where, f.answer);
          fits(where, f.text);
        }
      }
    } else {
      const { wstore: st, wgame: e } = H;
      const pack = words.map((l, at) => ({ text: l.split(' | ')[0], means: l.split(' | ')[1], at }));
      const start = { ...about, players: five, ...e.createRound({ n: 5, first: 0, total: 3, mix: 5, pack: pack.slice(0, 13) }) };
      await put(st, 'balderdash', start, 600);
      let end = e.toWrite(start);
      while (end.phase === 'write') end = e.write(end, e.writerNow(end), `Вигадане значення ${e.writerNow(end)}`);
      end = e.toVote(end);
      while (e.voterNow(end) >= 0) end = e.vote(end, e.voterNow(end), end.lines.findIndex((l) => !l.by.includes(e.voterNow(end))));
      end = e.toOpen(end);
      while (e.openingNow(end).at !== 'real') end = e.reveal(end);
      const real = end.pack[end.at];
      const swap = (g, x) => ({ ...g, pack: g.pack.map((p, i) => (i === g.at ? x : p)), lines: g.lines.map((l) => (l.of === real.text ? { ...l, of: x.text, text: x.means } : l)) });
      for (const x of pack) {
        st.game.value = swap(start, x);
        await wait(30);
        look('the word', x.text);
      }
      await put(st, 'balderdash', end, 600);
      for (const x of pack) {
        st.game.value = swap(end, x);
        await wait(30);
        look('the truth', x.text);
        look('the truth', x.means);
      }
    }
    return [...new Set(out)];
  }, [game, words]);
  failures += bad.length;
  console.log(`${game} ${w}×${h}: ${bad.length ? bad.length + ' problems' : `all ${words.length} words fit`}`, bad.slice(0, 12));
  await page.close();
});

await browser.close();
process.exit(failures ? 1 : 0);
