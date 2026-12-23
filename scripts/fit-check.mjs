// Every built-in location on the two screens that show it in large type — the open role card
// (deal) and the reveal — at the smallest phone sizes: neither may scroll.
// «Бункер» (docs/concepts/09-bunker.md §9.1, §10.3): a worst-case dossier (32-character traits of the
// widest letters, the longest «Вік і тіло») in the deal, the re-check, the picker, the exclusion and
// the public card (1 and 2 reveals), then every built-in item on the public card and every
// catastrophe on the briefing: nothing may scroll, every dossier value must fit its two-line row.
// Usage: npm run dev, then: node scripts/fit-check.mjs [spy|bunker|tlumach]
import { chromium } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';

const dir = 'src/games/spy/content/uk';
const mods = readdirSync(dir).map((f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')));
const locs = mods.flatMap((m) => m.locations.map((l) => [l, m.name]));
const SIZES = [[320, 515], [320, 568], [360, 640]];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const ONLY = process.argv[2] ?? '';
const browser = await chromium.launch({ channel: 'chrome' });
let failures = 0;
for (const [w, h] of ONLY && ONLY !== 'spy' ? [] : SIZES) {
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

/* ─────────────────────────── «Бункер» ─────────────────────────── */

const bdir = 'src/games/bunker/content/uk';
const bmods = readdirSync(bdir).map((f) => JSON.parse(readFileSync(`${bdir}/${f}`, 'utf8')));
const TRAIT_CATS = ['profession', 'body', 'health', 'hobby', 'baggage', 'fact'];
/** Every form of every built-in trait, with its category index. */
const items = bmods.flatMap((m) => TRAIT_CATS.flatMap((c, ci) => (m[c] ?? []).flatMap((x) => [x.t, x.m, x.f].filter(Boolean).map((t) => [ci, t]))));
const cats = bmods.flatMap((m) => m.catastrophe ?? []);
// The widest Cyrillic letters, in words a real trait could have (32 characters, the hard cap).
const WIDE = 'Щжшюмщж шюмщжшю мщжшюмщ жшюмщжш';
const WIDE_BODY = 'Чоловік · 18 років · щжшюмщжш шюмщжшюмщ'; // the longest «Вік і тіло»: sex, age, a 20-char detail

for (const [w, h] of ONLY && ONLY !== 'bunker' ? [] : SIZES) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await page.goto('http://localhost:5173/');
  await page.waitForFunction(() => !!window.__shpyhun?.bstore);
  const bad = await page.evaluate(
    async ([WIDE, WIDE_BODY, items, cats]) => {
      const { bstore: st, bengine: e, boffline: o, nav: n } = window.__shpyhun;
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const out = [];
      const tap = async () => {
        await wait(520); // the hand-over guard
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
      /** Every dossier value fits its two-line row (shrunk at most to 11 px). */
      const rowsFit = (where) => {
        for (const el of document.querySelectorAll('.bk-row__text')) {
          const box = el.parentElement;
          const size = parseFloat(getComputedStyle(el).fontSize);
          if (el.scrollHeight > box.clientHeight + 1 || el.scrollWidth > box.clientWidth + 1) out.push(`${where}: value overflows its row: ${el.textContent}`);
          else if (size < 11) out.push(`${where}: value below 11 px: ${el.textContent}`);
        }
      };
      const check = (where) => {
        const over = scroll();
        if (over > 1) out.push(`${where} +${over}px`);
        rowsFit(where);
      };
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
      if (!document.querySelector('.bk-secret')) out.push('deal: dossier not shown');
      check('deal');
      // The re-check of seat 0 from the discussion.
      s = worst(circle(dealAll(await fresh(8, 'full'))));
      await show(s);
      [...document.querySelectorAll('.bk-dock button')].find((b) => b.textContent.includes('Моє досьє'))?.click();
      await wait(350);
      document.querySelector('.bk-whogrid .bk-who')?.click();
      await wait(350);
      await tap();
      if (!document.querySelector('.bk-secret')) out.push('re-check: dossier not shown');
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
      s = G(s, (g) => e.settle(e.exclude(g, 0, Date.now() - 6000), Date.now()));
      await show(s);
      if (!document.querySelector('.bk-excluded__who')) out.push('exclusion: not shown');
      // The concept asks 320 × 515 of the deal and the re-check only; the exclusion fits from 568.
      if (innerHeight >= 560) check('exclusion');
      else rowsFit('exclusion');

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
        const f = document.querySelector('.bk-public__hero .fit');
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
      return out;
    },
    [WIDE, WIDE_BODY, items, cats],
  );
  failures += bad.length;
  console.log(`bunker ${w}×${h}: ${bad.length ? bad.length + ' problems' : `worst case and all ${items.length} items, ${cats.length} catastrophes fit`}`, bad.slice(0, 12));
  await page.close();
}

/* ─────────────────────────── «Тлумач»: every word, alone and over six team buttons ─────────────────────────── */

const allWords = ['easy', 'normal', 'hard'].flatMap((l) => JSON.parse(readFileSync(`src/games/tlumach/content/uk/${l}.json`, 'utf8')));
await Promise.all(
  (ONLY && ONLY !== 'tlumach' ? [] : SIZES).map(async ([w, h]) => {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    await page.goto('http://localhost:5173/');
    await page.waitForFunction(() => window.__shpyhun?.tstore, null, { timeout: 15000 });
    const bad = await page.evaluate(async (words) => {
      const { tstore: st, tengine: e, nav: n } = window.__shpyhun;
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
      const cfg = { sec: 90, target: 30, penalty: true, lastForAll: true, levels: ['easy'] };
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
      return out;
    }, allWords);
    failures += bad.length;
    console.log(`tlumach ${w}×${h}: ${bad.length ? bad.length + ' problems' : `all ${allWords.length} words fit`}`, bad.slice(0, 12));
    await page.close();
  }),
);

await browser.close();
process.exit(failures ? 1 : 0);
