// Layout sweep: every screen and sheet at many viewport sizes and both themes.
// Reports horizontal overflow, scrolling on screens that must fit, clipped text and
// overlapping elements, and saves a screenshot of each state.
// Usage: dev server on :5173 (npm run dev), then: node scripts/layout-sweep.mjs [outDir] [filter]
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT = process.argv[2] ?? 'test-results/layout';
const FILTER = process.argv[3] ?? '';
// 'insets': pretend to be a phone with a camera island and a home indicator (iPhone-like safe
// areas; the side cutout in landscape) and check that nothing readable or tappable sits in them.
const INSETS = process.argv[4] === 'insets';
// Realistic per size: small phones (iPhone SE / compact Android) have a status bar and no island;
// tall phones a camera island and a home indicator; tablets a status bar and a home bar.
function insetsFor(vp) {
  if (!vp.mobile) return { t: 0, b: 0, l: 0, r: 0 };
  const land = vp.width > vp.height;
  const short = Math.min(vp.width, vp.height);
  if (short >= 600) return land ? { t: 24, b: 20, l: 0, r: 0 } : { t: 24, b: 20, l: 0, r: 0 };
  if (land) return vp.width >= 800 ? { t: 0, b: 21, l: 59, r: 59 } : { t: 0, b: 0, l: 32, r: 0 };
  return vp.height >= 800 ? { t: 59, b: 34, l: 0, r: 0 } : { t: 24, b: 16, l: 0, r: 0 };
}
const BASE = 'http://localhost:5173/';
mkdirSync(OUT, { recursive: true });

const VIEWPORTS = [
  { name: 'p320', width: 320, height: 568, mobile: true },
  { name: 'p320s', width: 320, height: 515, mobile: true },
  { name: 'p360', width: 360, height: 640, mobile: true },
  { name: 'p375', width: 375, height: 667, mobile: true },
  { name: 'p390', width: 390, height: 844, mobile: true },
  { name: 'p412', width: 412, height: 915, mobile: true },
  { name: 'l640', width: 640, height: 360, mobile: true },
  { name: 'l844', width: 844, height: 390, mobile: true },
  { name: 't768', width: 768, height: 1024, mobile: true },
  { name: 't1024', width: 1024, height: 768, mobile: true },
  { name: 't640s', width: 640, height: 1024, mobile: true }, // 10" tablet after the 1.25 app scale
  { name: 'd1440', width: 1440, height: 900, mobile: false },
];

/** Screens that must fit without vertical scrolling (the rest may scroll). */
const MUST_FIT = new Set(['mo-deal', 'mo-card', 'mo-wait', 'mo-night', 'mo-night-open', 'mo-night-16', 'mo-night-family', 'mo-night-done', 'mo-night-locked', 'mo-night-paused', 'mo-night-cupid', 'mo-night-out', 'mo-night-spectator', 'mo-result', 'mo-result-don', 'mo-last', 'mo-defence', 'mo-spectator', 'home', 'home-resume', 'deal', 'card', 'ready', 'round', 'reveal', 'menu', 'mafia-home', 'mafia-home-resume', 'mafia-deal', 'mafia-card', 'online-deal', 'online-card', 'online-wait', 'online-round', 'online-round-player', 'online-vote', 'online-reveal', 'online-next']);

// In-page helpers reach the app's own modules through the dev server (same instances).
// The app's own module instances, exposed by src/main.tsx in dev builds (a fresh import() could
// load a second copy after hot updates and change nothing on screen).
const nav = 'window.__shpyhun.nav';
const store = 'window.__shpyhun.store';
const engine = 'window.__shpyhun.engine';
const mstore = 'window.__shpyhun.mstore';
const mengine = 'window.__shpyhun.mengine';
/** A Mafia game moved to a phase: deal all cards, then `steps` (JS over g, e = engine). */
const mafiaAt = (steps, setup = "{useNames:false,count:9,mafia:0,roles:['doctor','commissar','don','courtesan','kamikaze'],host:'host',voiceHost:false}") =>
  `(async()=>{const s=${mstore};const e=${mengine};s.endGame();s.patchSetup(${setup});s.startGame();let g=s.game.value;for(let i=0;i<g.players.length;i++){g=e.recordOpen(g,g.dealIdx);g=e.dealNext(g)}${steps};s.setGame(g);const n=${nav};n.resetTo({name:'mafia/home'});n.navigate({name:'mafia/game'})})()`;

/** An online Mafia room from a still preview (src/games/mafia/online/screens/preview.ts), built with the real rules. */
const mo = (state, then) => async (p) => {
  await p.evaluate(`(async()=>{const m=await import('/src/games/mafia/online/screens/preview.ts');m.showMafiaOnline(${JSON.stringify(state)})})()`);
  await p.waitForTimeout(300);
  if (then) await then(p);
};

/** An online room shown from a still preview (src/games/spy/online/screens/preview.ts), no relays. */
const online = (state, then) => async (p) => {
  await p.evaluate(`(async()=>{const m=await import('/src/games/spy/online/screens/preview.ts');m.showOnline(${JSON.stringify(state)})})()`);
  await p.waitForTimeout(250);
  if (then) await then(p);
};

const STATES = [
  { id: 'online-entry', go: online({ net: 'idle' }) },
  { id: 'online-entry-error', go: online({ net: 'failed', error: 'not-found' }, async (p) => p.locator('#online-code').fill('482109375512')) },
  { id: 'online-searching', go: online({ net: 'searching' }) },
  { id: 'online-lobby', go: online({ phase: 'lobby', admin: true }) },
  { id: 'online-lobby-player', go: online({ phase: 'lobby', players: 8 }) },
  { id: 'online-lobby-person', go: online({ phase: 'lobby', admin: true }, async (p) => p.locator('.people__btn').nth(1).click()) },
  { id: 'online-deal', go: online({ phase: 'deal' }) },
  { id: 'online-card', go: online({ phase: 'deal' }, async (p) => holdPad(p)), release: true },
  { id: 'online-wait', go: online({ phase: 'deal', ready: true, admin: true }) },
  { id: 'online-round', go: online({ phase: 'round', admin: true }) },
  { id: 'online-round-player', go: online({ phase: 'round', timerLeft: 0 }) },
  { id: 'online-vote', go: online({ phase: 'vote', admin: true, players: 8, voted: '1'.repeat(64) }) },
  { id: 'online-results', go: online({ phase: 'results', admin: true }) },
  { id: 'online-guess', go: online({ phase: 'round', spy: true }, async (p) => { await p.getByRole('button', { name: 'Моя роль' }).click(); await holdPad(p); await p.getByRole('button', { name: 'Я знаю локацію' }).click(); await p.locator('.online-guess__loc').nth(1).click(); }) },
  { id: 'online-reveal', go: online({ phase: 'reveal', admin: true }) },
  { id: 'online-next', go: online({ phase: 'round', seated: false }) },
  { id: 'online-conn', go: online({ phase: 'round', lost: true }, async (p) => p.locator('.conn').click()) },
  { id: 'mo-entry', go: mo({ net: 'idle' }) },
  { id: 'mo-asking', go: mo({ net: 'searching', asking: true }) },
  { id: 'mo-lobby', go: mo({ phase: 'lobby', admin: true }) },
  { id: 'mo-lobby-16', go: mo({ phase: 'lobby', players: 16 }) },
  { id: 'mo-deal', go: mo({ phase: 'deal', mafia: true }) },
  { id: 'mo-card', go: mo({ phase: 'deal', mafia: true, players: 12 }, async (p) => holdPad(p)), release: true },
  { id: 'mo-wait', go: mo({ phase: 'wait', admin: true }) },
  { id: 'mo-night', go: mo({ phase: 'night' }) },
  { id: 'mo-night-open', go: mo({ phase: 'night' }, openForm) },
  { id: 'mo-night-16', go: mo({ phase: 'night', players: 16 }, openForm) },
  { id: 'mo-night-family', go: mo({ phase: 'night', mafia: true, players: 12 }, openForm) },
  { id: 'mo-night-refused', go: mo({ phase: 'night', players: 16, seat: 1 }, async (p) => { await openForm(p); await p.locator('.mo-pick', { hasText: 'Тарас' }).click(); }) },
  { id: 'mo-night-done', go: mo({ phase: 'night', form: 'done', mafia: true, players: 16 }, openForm) },
  { id: 'mo-night-locked', go: mo({ phase: 'night', form: 'locked', players: 16 }, openForm) },
  { id: 'mo-night-paused', go: mo({ phase: 'night', form: 'paused', admin: true }, openForm) },
  { id: 'mo-night-cupid', go: mo({ phase: 'night', cupid: true, role: 'cupid' }, openForm) },
  { id: 'mo-night-out', go: mo({ phase: 'night', dead: true }) },
  { id: 'mo-night-spectator', go: mo({ phase: 'spectator' }) },
  { id: 'mo-result', go: mo({ phase: 'result', role: 'commissar', players: 12 }) },
  { id: 'mo-result-don', go: mo({ phase: 'result', role: 'don', players: 16 }) },
  { id: 'mo-notes', go: mo({ phase: 'result', role: 'journalist', players: 16 }, async (p) => { await p.getByRole('button', { name: 'Моя роль' }).click(); await holdPad(p); }), release: true },
  { id: 'mo-news', go: mo({ phase: 'news' }) },
  { id: 'mo-day', go: mo({ phase: 'day', admin: true, players: 16 }) },
  { id: 'mo-day-sheet', go: mo({ phase: 'day', players: 8 }, async (p) => p.locator('.online-vote__pick:not([disabled])').nth(1).click()) },
  { id: 'mo-vote', go: mo({ phase: 'vote', admin: true, players: 16 }) },
  { id: 'mo-allout', go: mo({ phase: 'allout' }) },
  { id: 'mo-defence', go: mo({ phase: 'defence', admin: true }) },
  { id: 'mo-verdict', go: mo({ phase: 'verdict', players: 12 }) },
  { id: 'mo-last', go: mo({ phase: 'last', admin: true }) },
  { id: 'mo-end', go: mo({ phase: 'end', admin: true, players: 12 }) },
  { id: 'mo-spectator', go: mo({ phase: 'spectator' }) },
  { id: 'mo-role', go: mo({ phase: 'day', mafia: true, players: 10 }, async (p) => { await p.getByRole('button', { name: 'Моя роль' }).click(); await holdPad(p); }), release: true },
  { id: 'mo-admin', go: mo({ phase: 'day', admin: true }, async (p) => p.getByRole('button', { name: 'Керування' }).click()) },
  { id: 'menu', go: async (p) => p.evaluate(`(async()=>{const n=${nav};n.resetTo({name:'menu'})})()`) },
  { id: 'mafia-home', go: async (p) => p.evaluate(`(async()=>{const s=${mstore};s.endGame();const n=${nav};n.resetTo({name:'mafia/home'})})()`) },
  {
    id: 'mafia-home-resume',
    go: async (p) => p.evaluate(`(async()=>{const s=${mstore};s.endGame();s.startGame();const n=${nav};n.resetTo({name:'mafia/home'})})()`),
    after: async (p) => p.evaluate(`(async()=>{const s=${mstore};s.endGame()})()`),
  },
  { id: 'mafia-setup', go: async (p) => p.evaluate(`(async()=>{const n=${nav};n.resetTo({name:'mafia/home'});n.navigate({name:'mafia/setup'})})()`) },
  { id: 'mafia-rules', go: async (p) => p.evaluate(`(async()=>{const n=${nav};n.resetTo({name:'mafia/home'});n.navigate({name:'mafia/rules'})})()`) },
  { id: 'mafia-roles', go: async (p) => p.evaluate(`(async()=>{const n=${nav};n.resetTo({name:'mafia/home'});n.navigate({name:'mafia/roles'})})()`) },
  { id: 'mafia-deal', go: async (p) => p.evaluate(`(async()=>{const s=${mstore};s.endGame();s.patchSetup({useNames:false,count:9});s.startGame();const n=${nav};n.resetTo({name:'mafia/home'});n.navigate({name:'mafia/game'})})()`) },
  { id: 'mafia-card', go: async (p) => { await p.evaluate(`(async()=>{const s=${mstore};s.endGame();s.startGame();const n=${nav};n.resetTo({name:'mafia/home'});n.navigate({name:'mafia/game'})})()`); await holdPad(p); }, release: true },
  { id: 'mafia-handoff', go: async (p) => p.evaluate(mafiaAt('')) },
  { id: 'mafia-day', go: async (p) => p.evaluate(mafiaAt('g=e.startFirst(g)')) },
  { id: 'mafia-night', go: async (p) => p.evaluate(mafiaAt('g=e.startNight(e.startFirst(g))')) },
  { id: 'mafia-morning', go: async (p) => p.evaluate(mafiaAt("g=e.startNight(e.startFirst(g));g={...g,players:g.players.map((x,i)=>i<2?{...x,alive:false,out:{at:1,day:false,cause:'mafia'}}:x)};g={...g,phase:'morning',report:'dawn',dead:[0,1]}")) },
  { id: 'mafia-vote', go: async (p) => p.evaluate(mafiaAt('g=e.startVote(e.startFirst(g),[0,1,2])')) },
  { id: 'mafia-end', go: async (p) => p.evaluate(mafiaAt("g={...e.startFirst(g),phase:'end',winner:'town'}")) },
  { id: 'home', go: async (p) => p.evaluate(`(async()=>{const n=${nav};n.resetTo({name:'spy/home'})})()`) },
  {
    id: 'home-resume',
    go: async (p) => p.evaluate(`(async()=>{const s=${store};s.endGame();s.startGame();const n=${nav};n.resetTo({name:'spy/home'})})()`),
    after: async (p) => p.evaluate(`(async()=>{const s=${store};s.endGame()})()`),
  },
  { id: 'setup', go: async (p) => p.evaluate(`(async()=>{const n=${nav};n.resetTo({name:'spy/setup'})})()`) },
  {
    id: 'setup-names',
    go: async (p) => p.evaluate(`(async()=>{const s=${store};s.patchSetup({useNames:true});['Олена','Тарас','Марія-Анастасія Довгоіменна','Іван','Петро'].forEach(x=>s.addPerson(x));const n=${nav};n.resetTo({name:'spy/setup'})})()`),
    after: async (p) => p.evaluate(`(async()=>{const s=${store};s.patchSetup({useNames:false})})()`),
  },
  { id: 'sheet-modules', go: async (p) => { await p.evaluate(`(async()=>{const n=${nav};n.resetTo({name:'spy/setup'})})()`); await clickText(p, 'Модулі'); } },
  { id: 'sheet-timer', go: async (p) => { await p.evaluate(`(async()=>{const n=${nav};n.resetTo({name:'spy/setup'})})()`); await clickText(p, 'Таймер'); } },
  { id: 'sheet-rules', go: async (p) => { await p.evaluate(`(async()=>{const n=${nav};n.resetTo({name:'spy/setup'})})()`); await clickText(p, 'Режим'); } },
  { id: 'sheet-spies', go: async (p) => { await p.evaluate(`(async()=>{const n=${nav};n.resetTo({name:'spy/setup'})})()`); await clickText(p, 'Шпигуни'); } },
  { id: 'rules', go: async (p) => p.evaluate(`(async()=>{const n=${nav};n.resetTo({name:'spy/rules'})})()`) },
  { id: 'settings', go: async (p) => p.evaluate(`(async()=>{const n=${nav};n.resetTo({name:'settings'})})()`) },
  { id: 'library', go: async (p) => p.evaluate(`(async()=>{const n=${nav};n.resetTo({name:'spy/library'})})()`) },
  { id: 'builtin', go: async (p) => p.evaluate(`(async()=>{const n=${nav};n.resetTo({name:'spy/library'});n.navigate({name:'spy/module',id:'places-classic'})})()`) },
  {
    id: 'editor',
    go: async (p) =>
      p.evaluate(`(async()=>{const s=${store};const id=s.createModule({name:'Дуже довга назва модуля для перевірки переносу',description:'Опис',locations:['Перша локація','Друга дуже-дуже довга локація з переносом','Третя']});const n=${nav};n.resetTo({name:'spy/library'});n.navigate({name:'spy/module',id})})()`),
  },
  { id: 'sheet-import', go: async (p) => { await p.evaluate(`(async()=>{const n=${nav};n.resetTo({name:'spy/library'})})()`); await p.getByRole('button', { name: 'Імпорт' }).first().click({ timeout: 3000 }); } },
  {
    id: 'deal',
    go: async (p) => p.evaluate(`(async()=>{const s=${store};s.endGame();s.patchSetup({useNames:false,count:5});s.startGame();const n=${nav};n.resetTo({name:'spy/game'})})()`),
  },
  { id: 'card', go: async (p) => { await p.evaluate(`(async()=>{const s=${store};s.endGame();s.startGame();const n=${nav};n.resetTo({name:'spy/game'})})()`); await holdPad(p); }, release: true },
  { id: 'leave', go: async (p) => { await p.evaluate(`(async()=>{const s=${store};s.endGame();s.startGame();const n=${nav};n.resetTo({name:'spy/game'})})()`); await p.waitForTimeout(200); await p.evaluate(`(async()=>{const n=${nav};n.goBack()})()`); } },
  {
    id: 'ready',
    go: async (p) => p.evaluate(`(async()=>{const s=${store};const e=${engine};s.endGame();s.startGame();let g=s.game.value;for(let i=0;i<g.players.length;i++){g=e.recordOpen(g,g.dealIdx);g=e.dealNext(g)}s.setGame(g);const n=${nav};n.resetTo({name:'spy/game'})})()`),
  },
  {
    id: 'round',
    go: async (p) => p.evaluate(`(async()=>{const s=${store};const e=${engine};s.endGame();s.patchSetup({timerWords:300});s.startGame();let g=s.game.value;for(let i=0;i<g.players.length;i++){g=e.recordOpen(g,g.dealIdx);g=e.dealNext(g)}g=e.startRound(g,Date.now());g=e.recordCheck(g,0);s.setGame(g);const n=${nav};n.resetTo({name:'spy/game'})})()`),
    after: async (p) => p.evaluate(`(async()=>{const s=${store};s.patchSetup({timerWords:0})})()`),
  },
  {
    id: 'round-over',
    go: async (p) => p.evaluate(`(async()=>{const s=${store};const e=${engine};s.endGame();s.patchSetup({timerWords:300});s.startGame();let g=s.game.value;for(let i=0;i<g.players.length;i++){g=e.recordOpen(g,g.dealIdx);g=e.dealNext(g)}g=e.startRound(g,Date.now()-301000);s.setGame(g);const n=${nav};n.resetTo({name:'spy/game'})})()`),
    after: async (p) => p.evaluate(`(async()=>{const s=${store};s.patchSetup({timerWords:0})})()`),
  },
  {
    id: 'reveal',
    go: async (p) => p.evaluate(`(async()=>{const s=${store};const e=${engine};s.endGame();s.startGame();let g=s.game.value;for(let i=0;i<g.players.length;i++){g=e.recordOpen(g,g.dealIdx);g=e.dealNext(g)}g=e.startRound(g,Date.now());g=e.reveal(g,Date.now());s.setGame(g);const n=${nav};n.resetTo({name:'spy/game'})})()`),
  },
];
// «Бункер» keeps its states in its own file (scripts/sweep/bunker-states.mjs).
(await import('./sweep/bunker-states.mjs')).addBunker(STATES, MUST_FIT);
(await import('./sweep/tlumach-states.mjs')).addTlumach(STATES, MUST_FIT);
(await import('./sweep/web-states.mjs')).addWeb(STATES);

async function clickText(p, text) {
  const el = p.locator('button, [role="button"]', { hasText: text }).first();
  await el.click({ timeout: 3000 });
  await p.waitForTimeout(350);
}

/** Open the covered night form with a tap, past the guard that keeps the opening tap from picking. */
async function openForm(p) {
  await holdPad(p);
  await p.waitForTimeout(450);
}

async function holdPad(p) {
  await p.waitForTimeout(550); // hand-over guard
  const pad = p.locator('.reveal-pad').first();
  const b = await pad.boundingBox();
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  // A tap opens the card on release (1.4: no press-and-hold).
  await p.mouse.down();
  await p.waitForTimeout(60);
  await p.mouse.up();
  await p.waitForTimeout(300);
}

/** In-page layout audit. */
function audit([mustFit, ins]) {
  const out = [];
  const de = document.documentElement;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (de.scrollWidth > vw + 1) out.push(`horizontal overflow ${de.scrollWidth - vw}px`);
  const layer = document.querySelector('.sheet, [role="dialog"], [role="alertdialog"]');
  if (mustFit && !layer && de.scrollHeight > vh + 1) out.push(`vertical scroll ${de.scrollHeight - vh}px on a screen that must fit`);
  const visible = (e) => {
    const r = e.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    // The body of a closed <details> keeps a layout box in Chromium (content-visibility: hidden).
    const closed = e.closest('details:not([open])');
    if (closed && !e.closest('summary')) return false;
    const st = getComputedStyle(e);
    return st.visibility !== 'hidden' && st.display !== 'none' && Number(st.opacity) > 0.05;
  };
  // Clipped text: a text-bearing element whose content is wider than its box, without an intended ellipsis.
  const scope = layer ?? document;
  for (const e of scope.querySelectorAll('h1,h2,h3,p,span,button,label,a,li,dt,dd,strong,b,small,div')) {
    if (!visible(e)) continue;
    const hasText = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!hasText) continue;
    const st = getComputedStyle(e);
    // Ellipsis is fine for user text in lists, never for a button's own label.
    if (st.textOverflow === 'ellipsis') {
      if (e.classList.contains('btn__label') && e.scrollWidth > e.clientWidth + 1) out.push(`truncated button "${e.textContent.trim().slice(0, 30)}"`);
      continue;
    }
    if (e.closest('.fit, .slab, .snipe, .home__logo, .redacted, [aria-hidden="true"]')) continue;
    if (e.scrollWidth > e.clientWidth + 2 && (st.overflow.includes('hidden') || st.overflowX === 'hidden' || st.overflowX === 'clip')) {
      out.push(`clipped text "${e.textContent.trim().slice(0, 40)}" (${e.className || e.tagName}) by ${e.scrollWidth - e.clientWidth}px`);
    }
    const r = e.getBoundingClientRect();
    if (r.right > vw + 1 && !e.closest('.snipe')) out.push(`off-screen right "${e.textContent.trim().slice(0, 30)}" (${e.className || e.tagName}) by ${Math.round(r.right - vw)}px`);
  }
  // Overlap: interactive controls and text blocks that intersect without one containing the other.
  const items = [...scope.querySelectorAll('button, a, input, textarea, select, [role="button"], h1, h2, h3, p, label')].filter(
    (e) => visible(e) && !e.closest('[aria-hidden="true"], .snipe, .reveal-pad__fill'),
  );
  // The part each element's scroll containers actually show: content scrolled out of view
  // (a long player list above the dock) is not an overlap.
  const clip = (e) => {
    const r = e.getBoundingClientRect();
    let { top, bottom, left, right } = r;
    for (let n = e.parentElement; n && n !== document.body; n = n.parentElement) {
      const o = getComputedStyle(n);
      if (/(auto|scroll|hidden|clip)/.test(o.overflowY + o.overflowX)) {
        const c = n.getBoundingClientRect();
        top = Math.max(top, c.top); bottom = Math.min(bottom, c.bottom); left = Math.max(left, c.left); right = Math.min(right, c.right);
      }
    }
    return { top, bottom: Math.max(top, bottom), left, right: Math.max(left, right) };
  };
  const rects = items.map(clip);
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i];
      const b = items[j];
      if (a.contains(b) || b.contains(a)) continue;
      const ra = rects[i];
      const rb = rects[j];
      const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
      const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      if (w > 3 && h > 3) {
        // Ignore elements stacked under an open layer.
        if (layer && (!layer.contains(a) || !layer.contains(b))) continue;
        // Ignore content scrolled under a sticky/fixed bar.
        const fixedA = a.closest('.topbar, .bottombar, .home__main, [class*="__bar"], .sheet__head, .sheet__foot');
        const fixedB = b.closest('.topbar, .bottombar, .home__main, [class*="__bar"], .sheet__head, .sheet__foot');
        if (!!fixedA !== !!fixedB) continue;
        out.push(`overlap ${w.toFixed(0)}×${h.toFixed(0)}: "${(a.textContent || a.getAttribute('aria-label') || a.tagName).trim().slice(0, 25)}" ⟂ "${(b.textContent || b.getAttribute('aria-label') || b.tagName).trim().slice(0, 25)}"`);
      }
    }
  }
  // Safe areas: text and controls must stay out of the camera island, the home indicator and
  // the side cutouts. (Scrolling content may pass under the bottom band; fixed/sticky things may not.)
  if (ins && (ins.t || ins.b || ins.l || ins.r)) {
    const pinned = (e) => {
      for (let n = e; n && n !== document.body; n = n.parentElement) {
        const pos = getComputedStyle(n).position;
        // Fixed, or sticky to the bottom (a bar stuck to the top can sit anywhere in the flow).
        if (pos === 'fixed' || (pos === 'sticky' && getComputedStyle(n).bottom !== 'auto')) return true;
      }
      return false;
    };
    const root = document.querySelector('.layer') ?? document;
    // The part of an element its scroll containers actually show (content scrolled out of a sheet doesn't count).
    const shownRect = (e) => {
      let r = e.getBoundingClientRect();
      let { top, bottom, left, right } = r;
      for (let n = e.parentElement; n && n !== document.body; n = n.parentElement) {
        const o = getComputedStyle(n);
        if (/(auto|scroll|hidden|clip)/.test(o.overflowY + o.overflowX)) {
          const c = n.getBoundingClientRect();
          top = Math.max(top, c.top); bottom = Math.min(bottom, c.bottom); left = Math.max(left, c.left); right = Math.min(right, c.right);
        }
      }
      return bottom > top && right > left ? { top, bottom, left, right } : null;
    };
    const things = [...root.querySelectorAll('button, a, input, textarea, select, h1, h2, h3, p, label, li, span')].filter((e) => {
      if (!visible(e) || e.closest('[aria-hidden="true"], .snipe') || !shownRect(e)) return false;
      return [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || /^(BUTTON|A|INPUT|TEXTAREA|SELECT)$/.test(e.tagName);
    });
    for (const e of things) {
      const r = shownRect(e);
      const name = (e.textContent || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 25);
      if (r.top < ins.t - 1 && r.bottom > 0) out.push(`under the top inset (${Math.round(ins.t - r.top)}px): "${name}"`);
      if (r.left < ins.l - 1) out.push(`under the left inset: "${name}"`);
      if (r.right > vw - ins.r + 1) out.push(`under the right inset: "${name}"`);
      if (r.bottom > vh - ins.b + 1 && r.top < vh && pinned(e)) out.push(`under the bottom inset (${Math.round(r.bottom - (vh - ins.b))}px): "${name}"`);
    }
  }
  return [...new Set(out)];
}

const browser = await chromium.launch({ channel: 'chrome' });
const report = [];
/** Viewport × theme pairs, a few at a time: each has its own browser context, so they cannot disturb one another. */
const JOBS = ['light', 'dark'].flatMap((theme) => VIEWPORTS.map((vp) => ({ theme, vp })));
const PARALLEL = 6;
const worker = async () => {
  for (let job = JOBS.shift(); job; job = JOBS.shift()) {
    const { theme, vp } = job;
    const ctx = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      isMobile: vp.mobile,
      hasTouch: vp.mobile,
      deviceScaleFactor: 1,
      colorScheme: theme,
    });
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(String(e.message)));
    await p.goto(BASE);
    await p.waitForSelector('main.screen');
    await p.waitForFunction(() => !!window.__shpyhun);
    const ins = INSETS ? insetsFor(vp) : null;
    if (ins) await p.addStyleTag({ content: `:root{--safe-t:${ins.t}px!important;--safe-b:${ins.b}px!important;--safe-l:${ins.l}px!important;--safe-r:${ins.r}px!important}` });
    await p.evaluate(`(async()=>{const s=${store};s.patchSettings({theme:'${theme}'})})()`);
    for (const st of STATES) {
      if (FILTER && !st.id.includes(FILTER)) continue;
      const key = `${theme}-${vp.name}-${st.id}`;
      let issues = [];
      try {
        await st.go(p);
        await p.waitForTimeout(st.id.startsWith('sheet') || st.id === 'leave' ? 450 : 300);
        issues = await p.evaluate(audit, [MUST_FIT.has(st.id), ins]);
        await p.screenshot({ path: `${OUT}/${key}.png` });
        if (st.release) await p.mouse.up();
        await st.after?.(p);
        // Close any layer before the next state.
        for (let i = 0; i < 3; i++) {
          const open = await p.evaluate(() => !!document.querySelector('.sheet, [role="dialog"], [role="alertdialog"]'));
          if (!open) break;
          await p.keyboard.press('Escape');
          await p.waitForTimeout(250);
        }
      } catch (e) {
        issues = [`ERROR ${String(e.message).split('\n')[0]}`];
        await p.mouse.up().catch(() => {});
      }
      if (errors.length) issues.push(...errors.splice(0).map((m) => `page error: ${m}`));
      if (issues.length) report.push({ key, issues });
    }
    await ctx.close();
  }
};
await Promise.all(Array.from({ length: PARALLEL }, worker));
await browser.close();
report.sort((a, b) => a.key.localeCompare(b.key));
writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 1));
for (const r of report) console.log(`${r.key}\n  - ${r.issues.join('\n  - ')}`);
console.log(`\n${report.length} states with issues (screenshots in ${OUT})`);
