#!/usr/bin/env node
/**
 * Stress test: what a table of impatient people does to the phone. From every state of the layout sweep
 * (scripts/sweep/states.mjs) it taps every control hundreds of times between two frames, drags several
 * fingers about, turns the phone over and over, presses back, types nonsense, sends the app away and calls
 * it back, and then asks:
 *
 *   - no error on the page, never a blank screen, no sideways scrolling;
 *   - a card never stays open when the app is put away;
 *   - the back button, the open sheets and the marks on the page agree with what is on the screen;
 *   - nothing opens twice; the menu is clean when it is reached;
 *   - the game on the screen is the game that is saved: a reload brings back the same one;
 *   - no tap costs more than a few milliseconds, and nothing is left behind (nodes, listeners).
 *
 *   npm run dev            (another terminal)
 *   node scripts/monkey.mjs [filter] [seed=1] [rounds=5] [jobs=2] [calm] [slow=1] [base=http://localhost:5173/]
 *
 * The same seed does the same things. States of online rooms are still pictures here and are left out:
 * rooms have their own storm (scripts/monkey-online.mjs, tests/unit/online-stress.test.ts).
 */
import { chromium } from '@playwright/test';
import { allStates } from './sweep/states.mjs';

const args = process.argv.slice(2);
const opt = (name, d) => args.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1) ?? d;
const FILTER = new RegExp(args.find((a) => !a.includes('=') && a !== 'calm') ?? '');
const SEED = Number(opt('seed', 1));
const ROUNDS = Number(opt('rounds', 5));
const JOBS = Number(opt('jobs', 2));
const SLOW = Number(opt('slow', 1));
const BASE = opt('base', 'http://localhost:5173/');
const { STATES } = await allStates();
const WANTED = STATES.filter((s) => !/online|-on-|^web-(join|ask)|^menu-back/.test(s.id) && FILTER.test(s.id));

/** Everything that happens inside the page; `s` is the seed. */
function monkey(seed) {
  let s = seed >>> 0 || 1;
  const rnd = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return ((s ^ (s >>> 15)) >>> 0) / 2 ** 32;
  };
  const pick = (xs) => xs[Math.floor(rnd() * xs.length)];
  const CONTROLS = 'button, a[href], input, textarea, label, [role="button"], [role="radio"], .layer, .paper__area, .toast__text';
  let id = 100;
  /** What leaves the page or the browser is not a matter for this test. */
  window.open = () => null;
  const away = (el) => el.closest?.('a[href]') || (el.closest?.('input')?.type === 'file');
  const point = () => {
    const all = [...document.querySelectorAll(CONTROLS)];
    if (all.length && rnd() < 0.85) {
      const r = pick(all).getBoundingClientRect();
      if (r.width && r.bottom > 0 && r.top < innerHeight) return [r.left + r.width * rnd(), Math.min(innerHeight - 1, Math.max(0, r.top + r.height * rnd()))];
    }
    return [rnd() * innerWidth, rnd() * innerHeight];
  };
  const send = (el, type, x, y, pointerId, more = {}) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, pointerId, isPrimary: true, pointerType: 'touch', button: type === 'pointermove' ? -1 : 0, detail: 1, ...more }));
  const log = [];
  const say = (el) => (el.closest?.('button, input, label, [role]')?.textContent || el.className?.toString() || el.tagName).trim().slice(0, 26);
  const tap = (x, y) => {
    const el = document.elementFromPoint(x, y);
    if (!el || away(el)) return;
    log.push(say(el));
    if (log.length > 14) log.shift();
    const p = ++id;
    send(el, 'pointerdown', x, y, p);
    const up = document.elementFromPoint(x, y) ?? el;
    send(up, 'pointerup', x, y, p);
    if (!el.isConnected) return;
    el.closest('input, textarea, button')?.focus?.();
    send(el, 'click', x, y, p);
  };
  const settle = () => new Promise((r) => setTimeout(r));
  const frame = () => new Promise((r) => requestAnimationFrame(r));
  const acts = {
    /** Taps that wait in the queue of a busy phone: only microtasks run between them. */
    async mash() {
      const t = performance.now();
      const n = 150;
      for (let i = 0; i < n; i++) {
        tap(...point());
        await null;
      }
      return (performance.now() - t) / n;
    },
    /** One control, over and over. */
    async drum() {
      const [x, y] = point();
      for (let i = 0; i < 40; i++) {
        tap(x, y);
        await (i % 3 ? null : settle());
      }
    },
    /** A tap in every frame. */
    async taps() {
      for (let i = 0; i < 40; i++) {
        tap(...point());
        await frame();
      }
    },
    /** Slower: long enough for the guards to let something through. */
    async play() {
      for (let i = 0; i < 6; i++) {
        tap(...point());
        await new Promise((r) => setTimeout(r, 320 + rnd() * 560));
      }
    },
    async keys() {
      for (let i = 0; i < 60; i++) {
        const el = document.activeElement ?? document.body;
        const key = pick(['Enter', ' ', 'Tab', 'Escape', 'ArrowDown', 'ArrowUp', 'a', 'Backspace']);
        el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
        if ((key === 'Enter' || key === ' ') && el.tagName === 'BUTTON') el.click();
        el.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true, cancelable: true }));
        if (key === 'Tab') pick([...document.querySelectorAll('button, input')])?.focus();
        await (i % 4 ? null : settle());
      }
    },
    async type() {
      const fields = [...document.querySelectorAll('input:not([type=checkbox]):not([type=file]), textarea')];
      for (let i = 0; i < 12 && fields.length; i++) {
        const el = pick(fields);
        el.focus();
        el.value = pick(['', '0', '99999', '-1', '  ', 'Ґанна’', '😀'.repeat(40), 'Щ'.repeat(500), '<img src=x onerror=alert(1)>', 'a\nb\nc', '\u202eabc', '3']).slice(0, el.maxLength > 0 ? el.maxLength : 5000);
        el.dispatchEvent(new InputEvent('input', { bubbles: true }));
        if (rnd() < 0.5) el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
        if (rnd() < 0.5) el.form?.requestSubmit?.();
        if (rnd() < 0.5) el.blur();
        await settle();
      }
    },
    /** Thousands of messages from the browser itself. */
    async noise() {
      for (let i = 0; i < 2000; i++) {
        window.dispatchEvent(new Event(pick(['resize', 'orientationchange', 'scroll', 'focus', 'online', 'offline'])));
        if (i % 200 === 0) await settle();
      }
    },
    async back() {
      for (let i = 0; i < 8; i++) {
        pick([() => history.back(), () => window.__shpyhun.nav.goBack(), () => window.__shpyhun.nav.systemBack(), () => tap(...point())])();
        await pick([() => null, settle, frame])();
      }
    },
    /** Put away and taken out again; whatever was open must be closed at once. */
    async away() {
      let bad = '';
      for (let i = 0; i < 10; i++) {
        const how = pick(['blur', 'hidden']);
        if (how === 'blur') window.dispatchEvent(new Event('blur'));
        else {
          Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
          document.dispatchEvent(new Event('visibilitychange'));
          if (rnd() < 0.3) window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
        }
        await null;
        await null;
        const open = document.querySelector('.role-card:not(.role-card--cover)');
        if (open && document.documentElement.classList.contains('role-open')) bad = 'a card stays open when the app is put away';
        if (document.querySelector('.tel--draw, .tel--say')) bad = 'the work stays open when the app is put away';
        for (let k = 0; k < 3; k++) {
          tap(...point());
          await null; // the screen is drawn before the next finger can land
        }
        delete document.visibilityState;
        document.dispatchEvent(new Event('visibilitychange'));
        window.dispatchEvent(new Event('focus'));
        await settle();
      }
      return bad;
    },
  };
  /** What must hold once the storm is over. */
  const check = () => {
    const out = [];
    const n = window.__shpyhun.nav;
    const st = n.stack.value;
    const root = document.documentElement;
    const app = document.getElementById('app');
    const layers = document.querySelectorAll('.layer').length;
    const deep = st.length > 1 || n.layersOpen();
    if (document.querySelector('.fatal')) out.push('fatal screen');
    if (!app?.querySelector('main.screen') || !app.innerText.trim()) out.push(`blank screen at ${st.at(-1).name}`);
    if (root.scrollWidth > innerWidth + 1) out.push(`sideways scroll ${root.scrollWidth} > ${innerWidth}`);
    // An open card of one's own is a layer too: «back» puts it away.
    const mine = !!document.querySelector('.role-card, .dossier, .bk-card, .mg-role');
    if (layers && !n.layersOpen()) out.push('a sheet that the back button does not know');
    if (!layers && !mine && n.layersOpen()) out.push('the back button closes something that is not there');
    if (root.classList.contains('has-layer') !== layers > 0) out.push(`has-layer is ${root.classList.contains('has-layer')} with ${layers} layers`);
    if (layers > 2) out.push(`${layers} layers at once`);
    if ((history.state?.shpyhun === 'trap') !== deep) out.push(`back button: trap ${history.state?.shpyhun === 'trap'}, deep ${deep}`);
    for (let i = 1; i < st.length; i++) if (JSON.stringify(st[i]) === JSON.stringify(st[i - 1])) out.push(`twice in a row: ${st[i].name}`);
    if (st.length > 5) out.push(`${st.length} screens deep: ${st.map((r) => r.name).join(' > ')}`);
    if (document.querySelector('.flood')) out.push('the growing field is still there');
    // «Зіпсований телефон» has a sheet to work on where the others have a card.
    const card = document.querySelector('.role-card:not(.role-card--cover), .tel--draw, .tel--say, .write, .jo, .cn--key');
    if (root.classList.contains('role-open') && !card) out.push('role-open without a card');
    if (document.querySelectorAll('.toast').length > 3) out.push('too many toasts');
    const bad = Object.keys(localStorage).filter((k) => k.includes('corrupt:'));
    if (bad.length) out.push(`damaged data: ${bad.join(', ')}`);
    return out;
  };
  const H = () => window.__shpyhun;
  /** Mafia keeps the clock of a day only while there is a day. */
  const table = (g) => (g && !['day', 'vote'].includes(g.phase) ? { ...g, clock: undefined } : g);
  /** A drawing everybody has seen is not kept over a restart. */
  const drawn = (g) => (g?.phase === 'end' ? null : (g ?? null));
  const games = () => ({ spy: H().store.game.value, mafia: table(H().mstore.game?.value), bunker: H().bstore?.play?.value, tlumach: H().tstore?.play?.value, artist: drawn(H().astore?.game?.value), telephone: drawn(H().pstore?.game?.value), justone: drawn(H().jstore?.game?.value), codenames: drawn(H().cstore?.game?.value), balderdash: drawn(H().wstore?.game?.value), fibs: drawn(H().fstore?.game?.value) });
  window.__monkey = { acts, check, log, games, seed: (v) => (s = v >>> 0 || 1), rnd };
}

const report = [];
const cost = [];
const browser = await chromium.launch({ channel: 'chrome' });
const queue = WANTED.map((st) => ({ st }));

async function worker(w) {
  const phone = { width: 360, height: 640 };
  const ctx = await browser.newContext({ viewport: phone, isMobile: true, hasTouch: true, deviceScaleFactor: 1, locale: 'uk-UA', serviceWorkers: 'block', reducedMotion: args.includes('calm') ? 'reduce' : 'no-preference' });
  ctx.setDefaultTimeout(8000);
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  if (SLOW > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOW });
  await cdp.send('Performance.enable');
  const errors = [];
  p.on('pageerror', (e) => errors.push(`${e.message} ${(e.stack ?? '').split('\n').slice(1, 4).map((l) => l.trim().replace(/\?t=\d+/, '').replace(/^at /, '')).join(' < ')}`));
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource|WebSocket|ERR_/.test(m.text()) && errors.push(`console: ${m.text().slice(0, 200)}`));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  const open = async () => {
    await p.goto(BASE, { timeout: 60_000 });
    await p.waitForFunction(() => !!window.__shpyhun?.astore && !!document.querySelector('main.screen'), null, { timeout: 60_000 });
    await p.evaluate(monkey, SEED);
  };
  await open();
  let r = SEED * 7919 + w;
  const rnd = () => ((r = (Math.imul(r, 48271) >>> 0) % 2147483647) / 2147483647);
  /** Real fingers, several at once, faster than the page can draw. */
  const swipes = async () => {
    const { width, height } = p.viewportSize();
    const sent = [];
    for (let k = 0; k < 10; k++) {
      const f = Array.from({ length: 1 + Math.floor(rnd() * 3) }, (_, id) => ({ id, x: rnd() * width, y: rnd() * height, dx: (rnd() - 0.5) * 60, dy: (rnd() - 0.5) * 60 }));
      const at = () => f.map(({ id, x, y }) => ({ id, x: Math.max(1, Math.min(width - 1, x)), y: Math.max(1, Math.min(height - 1, y)) }));
      sent.push(cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at() }));
      for (let i = 0; i < 12; i++) {
        for (const q of f) { q.x += q.dx; q.y += q.dy; }
        sent.push(cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at() }));
      }
      sent.push(cdp.send('Input.dispatchTouchEvent', { type: rnd() < 0.2 ? 'touchCancel' : 'touchEnd', touchPoints: [] }));
    }
    await Promise.allSettled(sent);
  };
  const turns = async () => {
    for (let k = 0; k < 14; k++) {
      const land = k % 2 === 0;
      await p.setViewportSize(land ? { width: 640, height: 360 } : phone);
      if (rnd() < 0.5) await p.evaluate(() => window.__monkey.acts.drum().then(() => {})).catch(() => {});
    }
    await p.setViewportSize(rnd() < 0.3 ? { width: 640, height: 360 } : phone);
  };
  let since = 0;
  let heap = 0;
  for (let job = queue.shift(); job; job = queue.shift()) {
    const { st } = job;
    const issues = [];
    const done = [];
    try {
      // The last state may have asked for a fresh page («Оновити», «Стерти все»).
      if (!(await p.evaluate(() => !!window.__monkey).catch(() => false))) await open();
      heap = await p.evaluate(() => Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6));
      await st.go(p).catch(() => {}); // a click of the state's own that did not land is no matter here
      const base = SEED * 1000 + hash(st.id);
      await p.evaluate((v) => window.__monkey.seed(v), base);
      r = base * 31 + 7;
      const kinds = ['mash', 'mash', 'drum', 'taps', 'play', 'keys', 'type', 'noise', 'back', 'away', 'swipes', 'turns'];
      for (let k = 0; k < ROUNDS; k++) {
        const kind = kinds[Math.floor(rnd() * kinds.length)];
        done.push(kind);
        if (kind === 'swipes') await swipes();
        else if (kind === 'turns') await turns();
        else {
          const got = await p.evaluate((n) => window.__monkey.acts[n](), kind);
          if (typeof got === 'string' && got) issues.push(got);
          if (kind === 'mash') cost.push({ id: st.id, ms: got });
        }
        // The page moved on by itself (a reload after «Стерти все»): that is allowed.
        if (!(await p.evaluate(() => !!window.__monkey))) throw new Error('reloaded');
      }
      await p.waitForTimeout(500);
      issues.push(...(await p.evaluate(() => window.__monkey.check())));
      const last = await p.evaluate(() => [...window.__monkey.log]);
      if (issues.length) issues.push(`after ${done.join(', ')}; last taps: ${last.join(' | ')}`);
      // What is saved is what is on the screen.
      if (++since % 6 === 0) {
        await p.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
        const before = await p.evaluate(() => JSON.stringify(window.__monkey.games()));
        await open();
        const after = await p.evaluate(() => JSON.stringify(window.__monkey.games()));
        await p.waitForTimeout(400); // stepping off the old «back» entry is the browser's to do
        const norm = (x) => JSON.parse(x);
        const [a, b] = [norm(before), norm(after)];
        for (const g of Object.keys(a)) if (!same(a[g], b[g])) issues.push(`${g}: another game after a reload: ${diff(a[g], b[g])}`);
        issues.push(...(await p.evaluate(() => window.__monkey.check())).map((x) => `after a reload: ${x}`));
      }
      await st.after?.(p).catch(() => {});
      await p.evaluate(async () => {
        const n = window.__shpyhun.nav;
        for (let k = 0; k < 6 && n.layersOpen(); k++) {
          n.systemBack();
          await new Promise((ok) => setTimeout(ok, 60));
        }
        n.resetTo({ name: 'menu' });
      });
      await p.waitForTimeout(150);
      const left = await p.evaluate(() => [...document.documentElement.classList].filter((c) => /^game-|on-stage|is-bright|role-open|has-layer/.test(c)));
      if (left.length) issues.push(`left on the menu: ${left.join(' ')}`);
    } catch (e) {
      const m = String(e.message).split('\n')[0];
      if (!/reloaded|Execution context was destroyed|navigation/.test(m)) issues.push(`the test itself: ${m} after ${done.join(', ')}`);
      if (/crashed/.test(m)) {
        // Too much for the page or for this computer: say so and go on with a fresh one.
        report.push(st.id);
        console.log(`${st.id}\n  - ${issues.join('\n  - ')}; ${heap} MB before it`);
        await ctx.close().catch(() => {});
        return worker(w);
      }
      await open().catch(() => {});
    }
    issues.push(...errors.splice(0).map((m) => `error: ${m}`));
    if (issues.length) {
      report.push(st.id);
      console.log(`${st.id}\n  - ${[...new Set(issues)].join('\n  - ')}`);
    }
  }
  // Nothing piles up: after all of this the menu is as light as it was.
  await cdp.send('HeapProfiler.collectGarbage');
  const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
  console.log(`worker ${w}: ${m.Nodes} nodes, ${m.JSEventListeners} listeners, ${Math.round(m.JSHeapUsedSize / 1e6)} MB on the menu`);
  await ctx.close();
}
/** The same state gets the same storm, whatever else is run with it. */
const hash = (t) => [...t].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7) % 100_000;
const same = (a, b) => diff(a, b) === '';
/**
 * The first difference of two saved games. Clocks go on (Mafia's waits after a restart), so numbers of time
 * are not compared, nor is the key under which Spy's history knows the pair that was dealt.
 */
function diff(a, b, path = '') {
  if (a === b || (a == null && b == null)) return '';
  if (/(At|Left|left|Until|Since|\.ends|\.away|locationKey)$/.test(path)) return '';
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return `${path}: ${JSON.stringify(a)?.slice(0, 60)} → ${JSON.stringify(b)?.slice(0, 60)}`;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const d = diff(a[k], b[k], `${path}.${k}`);
    if (d) return d;
  }
  return '';
}
await Promise.all(Array.from({ length: JOBS }, (_, w) => worker(w)));
await browser.close();
cost.sort((a, b) => b.ms - a.ms);
console.log(`\ndearest taps: ${cost.slice(0, 6).map((c) => `${c.id} ${c.ms.toFixed(1)} ms`).join(', ')}`);
console.log(`${WANTED.length} states, ${report.length} with something wrong`);
process.exit(report.length ? 1 : 0);
