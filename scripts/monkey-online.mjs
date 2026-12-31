#!/usr/bin/env node
/**
 * Stress test of the rooms: several real pages in one room (each its own device) over the local fake relay.
 * Everybody taps at whatever is on the screen as fast as an impatient person can, while phones lose the
 * network, are reloaded, put away and turned over. Then the storm stops, and within a minute
 *
 *   - everybody is back in the room and every phone holds the same game, with one admin;
 *   - no error on any page, no blank screen, no sheet that the back button does not know;
 *   - although every relay refuses what is over 100 messages a minute from one address, as public ones do.
 *
 *   npm run dev            (another terminal)
 *   node scripts/monkey-online.mjs [spy|mafia|bunker|artist|tlumach|telephone|justone|codenames|balderdash|fibs] [phones=4] [rounds=3] [seed=1] [sec=6] [limit=100] [say=1] [base=http://localhost:5173/]
 *
 * Real clocks and a real network path decide the order here, so the same seed gives a similar storm, not
 * the same one. The exact replays are in tests/unit/online-stress.test.ts.
 */
import { chromium } from '@playwright/test';
import { redirectRelays, startRelay } from '../tests/e2e/relay.ts';

const args = process.argv.slice(2);
const opt = (name, d) => args.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1) ?? d;
const PHONES = Number(opt('phones', 4));
const ROUNDS = Number(opt('rounds', 3));
const SEC = Number(opt('sec', 6));
const BASE = opt('base', 'http://localhost:5173/');
const OPEN = { spy: 'openSpyOnline', mafia: 'openMafiaOnline', bunker: 'openBunkerOnline', artist: 'openArtistOnline', tlumach: 'openAliasOnline', telephone: 'openTelephoneOnline', justone: 'openJustoneOnline', codenames: 'openCodenamesOnline', balderdash: 'openBalderdashOnline', fibs: 'openFibsOnline' };
const GAMES = args.filter((a) => a in OPEN);
const NAMES = ['Олена', 'Тарас', 'Іван', 'Софія', 'Марко', 'Ніна', 'Юрій', 'Леся', 'Остап', 'Ганна', 'Петро', 'Зоя', 'Лука', 'Марта', 'Денис', 'Віра'];
/** What a relay takes from one address in a minute (docs/concepts/07-online.md §7.1: play itself stays below 80). */
const LIMIT = Number(opt('limit', 100));
/** More than this is waste: something is said that need not be. */
const WASTE = 1.5 * LIMIT;

/** The first place where two saved games differ ('' when they are the same). */
function diff(a, b, path = '') {
  if (a === b) return '';
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return `${path}: ${JSON.stringify(a)?.slice(0, 80)} / ${JSON.stringify(b)?.slice(0, 80)}`;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const d = diff(a[k], b[k], `${path}.${k}`);
    if (d) return d;
  }
  return '';
}
const tally = (xs) => Object.entries(xs.reduce((m, x) => ({ ...m, [x]: (m[x] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ×${n}`).join(', ');
const same = (x, y) => x === y || (!!x && !!y && diff(JSON.parse(x), JSON.parse(y)) === '');

let r = Number(opt('seed', 1)) * 7919 + 1;
const rnd = () => ((r = Number((BigInt(r) * 48271n) % 2147483647n)) / 2147483647);
const pick = (xs) => xs[Math.floor(rnd() * xs.length)];
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** On the page, before the app: how much it writes. */
const counting = () => {
  const send = WebSocket.prototype.send;
  window.__writes = [];
  WebSocket.prototype.send = function (d) {
    if (typeof d === 'string' && d.startsWith('["EVENT"')) window.__writes.push([Date.now(), this.url.split('/').pop().split('?')[0], d.length]);
    return send.call(this, d);
  };
  window.open = () => null;
};

/** On the page, once the app is there: what kinds of messages it writes (on the wire they are sealed). */
async function kinds() {
  const { OnlineSession } = await import('/src/core/net/session.ts');
  window.__kinds ??= [];
  const seal = OnlineSession.prototype.envelope;
  OnlineSession.prototype.envelope = function (topic, key, msg, ...rest) {
    window.__kinds.push([Date.now(), msg.t === 'intent' ? msg.intent.kind : msg.t]);
    return seal.call(this, topic, key, msg, ...rest);
  };
}

/** On the page: tap about for `ms`. Leaving and removing people is left to the test itself. */
async function storm([ms, seed]) {
  let s = seed >>> 0 || 1;
  const rand = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return ((s ^ (s >>> 15)) >>> 0) / 2 ** 32;
  };
  const any = (xs) => xs[Math.floor(rand() * xs.length)];
  const NO = /Вийти|Вилучити|Поділитися|Відкрити в застосунку|Приєднатися|Створити/;
  const log = (window.__log = []);
  const said = (el) => (el.getAttribute('aria-label') || el.textContent || el.className).trim();
  const tap = (el) => {
    const b = el.getBoundingClientRect();
    const x = b.left + b.width / 2;
    const y = b.top + b.height / 2;
    const at = document.elementFromPoint(x, y);
    // Something else may lie there by now: a finger hits what is on top.
    const hit = at?.closest('button, a, label, [role]');
    if (!at || (hit && NO.test(said(hit)))) return;
    const more = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, isPrimary: true, pointerType: 'touch', button: 0, detail: 1, pointerId: 100 + log.length };
    at.dispatchEvent(new PointerEvent('pointerdown', more));
    at.dispatchEvent(new PointerEvent('pointerup', more));
    if (at.isConnected) at.dispatchEvent(new PointerEvent('click', more));
    log.push(`${said(hit ?? at).slice(0, 24)}`);
  };
  /** A finger over the sheet, words into the empty field: without them a drawing game stands still. */
  const work = () => {
    const pen = document.querySelector('.paper--live > svg .paper__area, .paper--live > .paper__area');
    for (const field of document.querySelectorAll('.tel-field:not(:disabled), .write__field:not(:disabled), .cn-ask')) {
      if (field.value) continue;
      field.value = any(['Кіт', 'Коти', 'Дядько несе щось велике', 'Не знаю, що це, але воно дуже сумне']);
      field.dispatchEvent(new InputEvent('input', { bubbles: true }));
    }
    if (!pen) return;
    const b = pen.getBoundingClientRect();
    const send = (type, x, y) => pen.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, clientX: b.left + b.width * x, clientY: b.top + b.height * y, isPrimary: true, pointerType: 'touch', button: type === 'pointermove' ? -1 : 0, pointerId: 90 }));
    send('pointerdown', rand(), rand());
    for (let i = 0; i < 12; i++) send('pointermove', rand(), rand());
    send('pointerup', rand(), rand());
  };
  /** What covers the page or sends the whole room back to the start: seldom, or nobody ever sees the middle of a game. */
  const SELDOM = /[Кк]імнат[аи]|Меню гри|Скопіювати|Закінчити|Завершити|Інше слово|Знаю це слово/;
  const end = performance.now() + ms;
  /** Every scene the storm got to; the end of a round shows only the last one. */
  const been = (window.__been ??= new Set());
  while (performance.now() < end) {
    been.add(document.querySelector('main.screen h1')?.innerText.replace(/\d+/g, 'N').slice(0, 40) ?? '');
    if (rand() < 0.3) work();
    const all = [...document.querySelectorAll('button, [role="radio"], input[type="checkbox"]')].filter((b) => !b.disabled && b.offsetParent && !NO.test(said(b)) && (!SELDOM.test(said(b)) || rand() < 0.2));
    const main = all.filter((b) => b.classList.contains('btn--primary'));
    const el = main.length && rand() < 0.4 ? any(main) : any(all);
    if (el) for (let i = rand() < 0.15 ? 12 : 1; i > 0 && el.isConnected; i--) tap(el);
    await new Promise((ok) => setTimeout(ok, rand() < 0.5 ? 30 : 60 + rand() * 500));
  }
}

/** On the page: where it stands. `null`: not in the room. */
async function where([game, open]) {
  const m = await import(`/src/games/${game}/online/store.ts`);
  const net = (await m[open]()).net;
  const room = net.room.value;
  const phase = net.phase.value;
  const mem = net.members.value;
  return {
    phase,
    error: net.error.value,
    host: net.amHost.value,
    admins: mem.filter((x) => x.admin).length,
    people: mem.length,
    online: mem.filter((x) => x.presence === 'online').length,
    at: room ? `${room.epoch}.${room.rev}` : '',
    // What only the host's phone holds (Mafia's roles, the bunker's cards) is not the room's.
    game: room ? JSON.stringify({ ...room.game, secret: undefined }) : '',
    step: room?.game?.pub?.phase ?? room?.game?.game?.phase ?? room?.game?.phase ?? 'lobby',
    route: window.__shpyhun.nav.route.value.name,
  };
}

/** On the page: the same questions that scripts/monkey.mjs asks. */
function check() {
  const out = [];
  const n = window.__shpyhun.nav;
  const root = document.documentElement;
  const layers = document.querySelectorAll('.layer').length;
  if (document.querySelector('.fatal')) out.push('fatal screen');
  if (!document.querySelector('#app main.screen')?.innerText.trim()) out.push(`blank screen at ${n.route.value.name}`);
  if (root.scrollWidth > innerWidth + 1) out.push(`sideways scroll ${root.scrollWidth} > ${innerWidth}`);
  if (layers && !n.layersOpen()) out.push('a sheet that the back button does not know');
  if (root.classList.contains('has-layer') !== layers > 0) out.push(`has-layer is wrong with ${layers} layers`);
  if (layers > 2) out.push(`${layers} layers at once`);
  if (document.querySelectorAll('.toast').length > 3) out.push('too many toasts');
  const code = document.querySelector('.conn__code, .online-code-hero, .conn-trouble');
  if (/\/online/.test(n.route.value.name) && !code) out.push('no code of the room on the screen');
  const bad = Object.keys(localStorage).filter((k) => k.includes('corrupt:'));
  if (bad.length) out.push(`damaged data: ${bad.join(', ')}`);
  return out;
}

let wrong = 0;
const browser = await chromium.launch({ channel: 'chrome' });
for (const game of GAMES.length ? GAMES : Object.keys(OPEN)) {
  const relay = await startRelay(LIMIT);
  const tell = (m) => {
    wrong++;
    console.log(`  - ${game}: ${m}`);
  };
  const phones = [];
  for (let i = 0; i < PHONES; i++) {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true, locale: 'uk-UA', serviceWorkers: 'block' });
    ctx.setDefaultTimeout(20_000);
    await redirectRelays(ctx, relay.port);
    await ctx.addInitScript(counting);
    const page = await ctx.newPage();
    const phone = { i, name: NAMES[i], page, errors: [], writes: [], kinds: [] };
    page.on('pageerror', (e) => phone.errors.push(`${e.message} ${(e.stack ?? '').split('\n').slice(1, 4).map((l) => l.trim()).join(' < ')}`));
    page.on('console', (m) => m.type() === 'error' && !/Failed to load resource|WebSocket|ERR_/.test(m.text()) && phone.errors.push(`console: ${m.text().slice(0, 200)}`));
    phones.push(phone);
  }
  const ready = async (p) => {
    await p.waitForFunction(() => !!window.__shpyhun?.astore && !!document.querySelector('main.screen'), null, { timeout: 60_000, polling: 200 });
    await p.evaluate(kinds);
  };
  const see = (ph) => ph.page.evaluate(where, [game, OPEN[game]]);
  const keepWrites = async (ph) => {
    ph.writes.push(...(await ph.page.evaluate(() => window.__writes.splice(0)).catch(() => [])));
    ph.kinds.push(...(await ph.page.evaluate(() => (window.__kinds ?? []).splice(0)).catch(() => [])));
  };
  /** Through the door, as a guest with the code would. */
  const enter = async (ph, code) => {
    await keepWrites(ph);
    // Another address each time: the browser does not load a page again for a new fragment.
    await ph.page.goto(`${BASE}?${Date.now()}#r=${code}&g=${game}`);
    await ready(ph.page);
    const p = ph.page;
    const back = p.getByRole('button', { name: `Повернутися в кімнату ${code}` });
    const join = p.getByRole('button', { name: 'Приєднатися', exact: true });
    const inside = p.locator('.conn__code, .online-code-hero');
    await back.or(join).or(inside).first().waitFor();
    // An unfinished game of its own: the link asks first.
    const ask = p.locator('[role="alertdialog"], [role="dialog"]').getByRole('button', { name: 'Приєднатися', exact: true });
    if (await ask.count()) await ask.click().then(() => sleep(600));
    if (await inside.count()) return;
    if (await back.count()) return void (await back.click());
    await p.locator('#online-name').fill(ph.name);
    await join.click();
  };

  const [a] = phones;
  await a.page.goto(BASE);
  await ready(a.page);
  await a.page.evaluate((g) => window.__shpyhun.nav.navigate({ name: `${g}/online` }), game);
  await a.page.locator('#online-name').fill(a.name);
  await a.page.getByRole('button', { name: 'Створити кімнату' }).click();
  const hero = a.page.locator('.online-code-hero');
  await hero.filter({ hasText: /^[0-9A-Z]{5}$/ }).waitFor({ timeout: 40_000 });
  const code = (await hero.textContent()).trim();
  for (const ph of phones.slice(1)) await enter(ph, code);

  const steps = {};
  const begun = Date.now();
  let slowest = 0;
  for (let round = 0; round <= ROUNDS; round++) {
    const did = [];
    if (round) {
      const trouble = async (ph) => {
        const what = pick(['net', 'reload', 'hidden', 'turn', 'none', 'none']);
        did.push(`${ph.name} ${what}`);
        await sleep(rnd() * SEC * 500);
        if (what === 'net') {
          await ph.page.evaluate(() => (window.__netOffline(true), window.dispatchEvent(new Event('offline'))));
          await sleep(1500 + rnd() * SEC * 1000);
          await ph.page.evaluate(() => (window.__netOffline(false), window.dispatchEvent(new Event('online'))));
        } else if (what === 'reload') {
          await keepWrites(ph);
          await ph.page.reload();
          await ready(ph.page);
        } else if (what === 'hidden') {
          for (const v of ['hidden', 'visible']) {
            await ph.page.evaluate((x) => {
              Object.defineProperty(document, 'visibilityState', { configurable: true, value: x });
              document.dispatchEvent(new Event('visibilitychange'));
            }, v);
            await sleep(1500);
          }
        } else if (what === 'turn') {
          for (let k = 0; k < 8; k++) await ph.page.setViewportSize(k % 2 ? { width: 360, height: 640 } : { width: 640, height: 360 });
        }
      };
      await Promise.all(phones.flatMap((ph) => [ph.page.evaluate(storm, [SEC * 1000, Math.floor(rnd() * 2 ** 31)]).catch(() => {}), trouble(ph).catch((e) => did.push(`(${String(e.message).split('\n')[0].slice(0, 80)})`))]));
    }
    // Calm. Whoever is outside goes back in; then all of them must agree.
    const t0 = Date.now();
    let seen = [];
    let ok = false;
    const sent = new Map();
    while (Date.now() - t0 < 60_000) {
      seen = await Promise.all(phones.map((ph) => see(ph).catch(() => ({ phase: 'loading', at: '', game: '' }))));
      for (const [i, s] of seen.entries()) {
        if (s.phase === 'joined' || s.phase === 'searching' || s.phase === 'loading' || Date.now() - (sent.get(i) ?? 0) < 12_000) continue;
        sent.set(i, Date.now());
        did.push(`${phones[i].name} was outside (${s.phase}${s.error ? ` ${s.error}` : ''}, ${s.route}): ${await phones[i].page.evaluate(() => (window.__log ?? []).slice(-300).filter((x, k, xs) => x !== xs[k - 1]).slice(-24).join(' | ')).catch(() => '')}`);
        await enter(phones[i], code).catch((e) => did.push(`(${phones[i].name}: ${String(e.message).split('\n')[0].slice(0, 80)})`));
      }
      // Those who came back as somebody new need the admin's word.
      for (const ph of phones) await ph.page.getByRole('button', { name: 'Пустити', exact: true }).click({ timeout: 300 }).catch(() => {});
      ok = seen.every((s) => s.phase === 'joined' && same(s.game, seen[0].game) && s.online === s.people && s.admins === 1) && seen.filter((s) => s.host).length === 1;
      if (ok) break;
      await sleep(400);
    }
    const took = (Date.now() - t0) / 1000;
    slowest = Math.max(slowest, took);
    steps[seen[0].step] = (steps[seen[0].step] ?? 0) + 1;
    if (opt('say')) console.log(`    round ${round} ${took.toFixed(1)} s: ${did.join(', ')}`);
    if (!ok) tell(`round ${round}: no agreement in a minute after ${did.join(', ')}\n      ${seen.map((s, i) => `${phones[i].name}: ${s.phase}${s.error ? ` ${s.error}` : ''} ${s.at} ${s.step} host ${s.host} admins ${s.admins} online ${s.online}/${s.people} ${s.route}${same(s.game, seen[0].game) || !s.game || !seen[0].game ? '' : ` differs from ${phones[0].name} in ${diff(JSON.parse(seen[0].game), JSON.parse(s.game))}`}`).join('\n      ')}`);
    await sleep(300);
    for (const ph of phones) {
      await keepWrites(ph);
      const issues = [...(await ph.page.evaluate(check).catch((e) => [String(e.message).split('\n')[0]])), ...ph.errors.splice(0).map((e) => `error: ${e}`)];
      if (issues.length) tell(`round ${round}, ${ph.name} at ${seen[ph.i].step}: ${[...new Set(issues)].join('; ')} after ${did.join(', ')}; last taps: ${(await ph.page.evaluate(() => (window.__log ?? []).slice(-6))).join(' | ')}`);
    }
  }
  // The busiest minute at one relay, all the phones behind one address.
  const all = phones.flatMap((ph) => ph.writes);
  let most = 0;
  let from = 0;
  for (const h of new Set(all.map((w) => w[1]))) {
    const ts = all.filter((w) => w[1] === h).map((w) => w[0]).sort((x, y) => x - y);
    for (let i = 0, j = 0; j < ts.length; j++) {
      while (ts[j] - ts[i] > 60_000) i++;
      if (j - i + 1 > most) [most, from] = [j - i + 1, ts[i]];
    }
  }
  if (most > WASTE) tell(`${most} messages to one relay in a minute, ${LIMIT} is what a relay takes (what was said in it: ${phones.map((ph) => `${ph.name} ${tally(ph.kinds.filter(([t]) => t >= from && t < from + 60_000).map(([, k]) => k))}`).join('; ')})`);
  const been = new Set((await Promise.all(phones.map((p) => p.page.evaluate(() => [...(window.__been ?? [])]).catch(() => [])))).flat());
  if (process.env.SCENES) console.log(`  headings: ${[...been].join(' / ')}`);
  console.log(`${game}: ${ROUNDS} rounds in ${Math.round((Date.now() - begun) / 1000)} s; agreed within ${slowest.toFixed(1)} s; at most ${most} messages a minute to one relay (${relay.refused()} refused), the longest ${Math.max(0, ...all.map((w) => w[2]))} bytes; seen ${Object.entries(steps).map(([k, n]) => `${k} ×${n}`).join(', ')}`);
  for (const ph of phones) await ph.page.context().close();
  await relay.close();
}
await browser.close();
console.log(wrong ? `${wrong} things wrong` : 'nothing wrong');
process.exit(wrong ? 1 : 0);
