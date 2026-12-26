// Layout sweep: every screen and sheet at many viewport sizes (the app has one appearance).
// Reports horizontal overflow, scrolling on screens that must fit, clipped text and
// overlapping elements, and saves a screenshot of each state.
// Usage: dev server on :5173 (npm run dev), then:
//   node scripts/layout-sweep.mjs [outDir] [filter] [insets] [still] [calm] [sizes=p320s,p390] [base=http://localhost:5173/]
// The filter is a part of a state's id, or several separated by «|»; «^» anchors it to the start.
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT = process.argv[2] ?? 'test-results/layout';
const FILTER = new RegExp(/=|^(insets|still|calm)$/.test(process.argv[3] ?? '') ? '' : (process.argv[3] ?? ''));
// 'insets': pretend to be a phone with a camera island and a home indicator (iPhone-like safe
// areas; the side cutout in landscape) and check that nothing readable or tappable sits in them.
const INSETS = process.argv.includes('insets');
// 'still': every state draws the same cards and names each time, so the pictures of two versions
// (another one served elsewhere, `base=`) can be compared pixel by pixel.
const STILL = process.argv.includes('still');
// 'calm': a phone with «Reduce motion» on.
const CALM = process.argv.includes('calm');
/** `name=a,b` anywhere among the arguments. */
const list = (name) => process.argv.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1).split(',');
const SIZES = list('sizes');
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
const BASE = list('base')?.[0] ?? 'http://localhost:5173/';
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
const MUST_FIT = new Set(['home', 'home-resume', 'deal', 'card', 'card-long', 'round', 'round-clock', 'round-clock-long', 'round-away', 'round-over', 'vote', 'vote-spy', 'reveal', 'reveal-two', 'menu', 'online-deal', 'online-card', 'online-wait', 'online-round', 'online-round-player', 'online-reveal', 'online-next']);

// In-page helpers reach the app's own modules through the dev server (same instances).
// The app's own module instances, exposed by src/main.tsx in dev builds (a fresh import() could
// load a second copy after hot updates and change nothing on screen).
const nav = 'window.__shpyhun.nav';
const store = 'window.__shpyhun.store';
const engine = 'window.__shpyhun.engine';

/** An offline Spy round after the deal (or during it with `deal`), changed by `steps` (JS over g, e = engine). */
const spyAt = (steps, { deal = false, count = 6, timerWords = 0, mode = 'words' } = {}) =>
  `(async()=>{const s=${store};const e=${engine};s.endGame();s.patchSetup({useNames:false,mode:'${mode}',count:${count},timerWords:${timerWords}});s.startGame();let g=s.game.value;${deal ? '' : 'for(let i=0;i<g.players.length;i++)g=e.dealNext(e.recordOpen(g,g.dealIdx));'}${steps};s.setGame(g);const n=${nav};n.resetTo({name:'spy/game'})})()`;

/** An online room shown from a still preview (src/games/spy/online/screens/preview.ts), no relays. */
const online = (state, then) => async (p) => {
  await p.evaluate(`(async()=>{const m=await import('/src/games/spy/online/screens/preview.ts');m.showOnline(${JSON.stringify(state)})})()`);
  await p.waitForTimeout(250);
  if (then) await then(p);
};

const STATES = [
  { id: 'online-entry', go: online({ net: 'idle' }) },
  { id: 'online-entry-error', go: online({ net: 'failed', error: 'not-found' }, async (p) => p.locator('#online-code').fill('A7K3M')) },
  { id: 'online-searching', go: online({ net: 'searching' }) },
  { id: 'online-entry-back', go: online({ net: 'failed', error: 'moved', back: true }) },
  { id: 'online-returning', go: online({ net: 'searching', back: true }) },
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
  { id: 'online-guess', go: online({ phase: 'round', spy: true }, async (p) => { await p.getByRole('button', { name: 'Моя роль' }).click(); await holdPad(p); await p.getByRole('button', { name: 'Я знаю локацію' }).click(); await p.locator('.sheet .pick').nth(1).click(); }) },
  { id: 'online-tie', go: online({ phase: 'results', admin: true, tie: true }) },
  { id: 'online-lobby-24', go: online({ phase: 'lobby', admin: true, players: 24 }) },
  { id: 'online-settings', go: online({ phase: 'lobby', admin: true }, async (p) => clickText(p, 'Загадуємо')) },
  { id: 'online-reveal', go: online({ phase: 'reveal', admin: true }) },
  { id: 'online-next', go: online({ phase: 'round', seated: false }) },
  { id: 'online-conn', go: online({ phase: 'round', line: 'lost' }, async (p) => p.locator('.conn').click()) },
  { id: 'online-near-lobby', go: online({ phase: 'lobby', admin: true, near: true, old: true }) },
  { id: 'online-near-wait', go: online({ phase: 'deal', admin: true, near: true, ready: true }) },
  { id: 'online-near-round', go: online({ phase: 'round', admin: true, near: true }) },
  { id: 'online-near-names', go: online({ phase: 'reveal', admin: true, near: true }) },
  { id: 'online-near-end', go: online({ phase: 'reveal', admin: true, near: true, word: true }) },
  { id: 'online-line', go: online({ phase: 'round', line: 'host' }) },
  // The large code has gone up with the list: the corner shows it.
  { id: 'online-lobby-down', go: online({ phase: 'lobby', admin: true, players: 16 }, async (p) => { await p.locator('.online__body').evaluate((el) => el.scrollTo(0, 9999)); await p.waitForTimeout(300); }) },
  { id: 'menu', go: async (p) => p.evaluate(`(async()=>{const n=${nav};n.resetTo({name:'menu'})})()`) },
  // The room this phone fell out of (concept 07 §18.4).
  ...['game', 'lobby'].map((stage) => ({
    id: stage === 'game' ? 'menu-back' : 'menu-back-lobby',
    go: async (p) => p.evaluate(`(async()=>{const d=await import('/src/core/state/dropped.ts');const n=${nav};n.resetTo({name:'menu'});d.dropped.value={game:'${stage === 'game' ? 'bunker' : 'spy'}',code:'A7K3M',stage:'${stage}',left:false}})()`),
    after: async (p) => p.evaluate(`(async()=>{(await import('/src/core/state/dropped.ts')).dropped.value=null})()`),
  })),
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
  { id: 'sheet-modules', go: async (p) => { await p.evaluate(`(async()=>{const n=${nav};n.resetTo({name:'spy/setup'})})()`); await clickText(p, 'Загадуємо'); } },
  { id: 'sheet-timer', go: async (p) => { await p.evaluate(`(async()=>{const n=${nav};n.resetTo({name:'spy/setup'})})()`); await clickText(p, 'Раунд'); } },
  { id: 'sheet-rules', go: async (p) => { await p.evaluate(`(async()=>{const n=${nav};n.resetTo({name:'spy/setup'})})()`); await clickText(p, 'Називаємо'); } },
  { id: 'sheet-spies', go: async (p) => { await p.evaluate(`(async()=>{const n=${nav};n.resetTo({name:'spy/setup'})})()`); await clickText(p, 'Серед нас'); } },
  { id: 'sheet-people', go: async (p) => { await p.evaluate(`(async()=>{const n=${nav};n.resetTo({name:'spy/setup'})})()`); await clickText(p, 'Граємо'); } },
  { id: 'rules', go: async (p) => p.evaluate(`(async()=>{const n=${nav};n.resetTo({name:'spy/rules'})})()`) },
  { id: 'settings', go: async (p) => p.evaluate(`(async()=>{const n=${nav};n.resetTo({name:'settings'})})()`) },
  { id: 'library', go: async (p) => p.evaluate(`(async()=>{const n=${nav};n.resetTo({name:'spy/library'})})()`) },
  { id: 'builtin', go: async (p) => p.evaluate(`(async()=>{const n=${nav};n.resetTo({name:'spy/library'});n.navigate({name:'spy/module',id:'places-classic'})})()`) },
  {
    id: 'editor',
    go: async (p) =>
      p.evaluate(`(async()=>{const s=${store};const id=s.createModule({name:'Дуже довга назва набору для перевірки переносу',description:'Опис',locations:['Перша локація','Друга дуже-дуже довга локація з переносом','Третя']});const n=${nav};n.resetTo({name:'spy/library'});n.navigate({name:'spy/module',id})})()`),
  },
  { id: 'sheet-import', go: async (p) => { await p.evaluate(`(async()=>{const n=${nav};n.resetTo({name:'spy/library'})})()`); await p.getByRole('button', { name: 'Імпорт' }).first().click({ timeout: 3000 }); } },
  {
    id: 'deal',
    go: async (p) => p.evaluate(`(async()=>{const s=${store};s.endGame();s.patchSetup({useNames:false,count:5});s.startGame();const n=${nav};n.resetTo({name:'spy/game'})})()`),
  },
  { id: 'card', go: async (p) => { await p.evaluate(`(async()=>{const s=${store};s.endGame();s.startGame();const n=${nav};n.resetTo({name:'spy/game'})})()`); await holdPad(p); }, release: true },
  { id: 'leave', go: async (p) => { await p.evaluate(`(async()=>{const s=${store};s.endGame();s.startGame();const n=${nav};n.resetTo({name:'spy/game'})})()`); await p.waitForTimeout(200); await p.evaluate(`(async()=>{const n=${nav};n.goBack()})()`); } },
  { id: 'card-long', go: async (p) => { await p.evaluate(spyAt(`g={...g,location:'Спостережний майданчик',dealIdx:g.players.findIndex((_x,i)=>!g.spies.includes(i))}`, { deal: true })); await holdPad(p); }, release: true },
  // «Схоже слово»
  { id: 'near-setup', go: async (p) => p.evaluate(`(async()=>{const s=${store};s.endGame();s.patchSetup({mode:'near',count:9,useNames:false});const n=${nav};n.resetTo({name:'spy/setup'})})()`), after: spyWords },
  { id: 'near-sheet', go: async (p) => { await p.evaluate(`(async()=>{const s=${store};s.endGame();s.patchSetup({mode:'near',count:5});const n=${nav};n.resetTo({name:'spy/setup'})})()`); await clickText(p, 'схоже слово'); }, after: spyWords },
  { id: 'near-card', go: async (p) => { await p.evaluate(spyAt(`g={...g,location:'Пральна машина',near:'Швейна машина',dealIdx:g.spies[0]?0:1}`, { deal: true, mode: 'near' })); await holdPad(p); }, release: true, after: spyWords },
  { id: 'near-card-spy', go: async (p) => { await p.evaluate(spyAt(`g={...g,location:'Дитячий садок',near:'Літній табір',dealIdx:g.spies[0]}`, { deal: true, mode: 'near' })); await holdPad(p); }, release: true, after: spyWords },
  { id: 'near-round', go: async (p) => p.evaluate(spyAt('g=e.recordCheck(g,0)', { mode: 'near' })), after: spyWords },
  { id: 'near-round-clock', go: async (p) => p.evaluate(spyAt('g=e.resumeTimer(g,Date.now())', { mode: 'near', timerWords: 300 })), after: spyWords },
  { id: 'near-recheck', go: async (p) => { await p.evaluate(spyAt('g=e.recordCheck(g,0)', { mode: 'near' })); await clickText(p, 'Моє слово'); }, after: spyWords },
  { id: 'near-spy', go: async (p) => p.evaluate(spyAt(`g={...g,location:'Літній табір',near:'Дитячий садок'};g=e.openAnswer(e.callVote(g,Date.now()),'spy')`, { mode: 'near' })), after: spyWords },
  { id: 'near-end', go: async (p) => p.evaluate(spyAt(`g={...g,location:'Швейна машина',near:'Пральна машина'};g=e.openAnswer(e.openAnswer(e.callVote(g,Date.now()),'spy'),'place')`, { mode: 'near' })), after: spyWords },
  { id: 'near-end-two', go: async (p) => p.evaluate(spyAt(`g={...g,location:'Веселка',near:'Світанок'};g=e.openAnswer(e.openAnswer(e.callVote(g,Date.now()),'spy'),'place')`, { mode: 'near', count: 12 })), after: spyWords },
  { id: 'round', go: async (p) => p.evaluate(spyAt('g=e.recordCheck(g,0)')) },
  { id: 'round-clock', go: async (p) => p.evaluate(spyAt('g=e.resumeTimer(e.recordCheck(g,0),Date.now())', { timerWords: 420 })) },
  { id: 'round-clock-long', go: async (p) => p.evaluate(spyAt('g=e.resumeTimer(g,Date.now())', { timerWords: 2700 })) },
  { id: 'round-away', go: async (p) => p.evaluate(spyAt('g={...g,timerLeft:200000,timerEndsAt:null,awayEndsAt:Date.now()+65000}', { timerWords: 420 })) },
  { id: 'round-over', go: async (p) => p.evaluate(spyAt('g={...g,timerLeft:0,timerEndsAt:null}', { timerWords: 420 })) },
  { id: 'round-list', go: async (p) => { await p.evaluate(spyAt('')); await clickText(p, 'Локації'); } },
  { id: 'round-role', go: async (p) => { await p.evaluate(spyAt('')); await clickText(p, 'Моя роль'); } },
  { id: 'vote', go: async (p) => p.evaluate(spyAt('g=e.callVote(g,Date.now())')) },
  { id: 'vote-spy', go: async (p) => p.evaluate(spyAt("g=e.openAnswer(e.callVote(g,Date.now()),'spy')")) },
  { id: 'reveal', go: async (p) => p.evaluate(spyAt("g=e.reveal({...g,location:'Спостережний майданчик'},Date.now())")) },
  { id: 'reveal-two', go: async (p) => p.evaluate(spyAt('g=e.reveal(g,Date.now())', { count: 12 })) },
];
// Every other game keeps its states in a file of its own.
(await import('./sweep/mafia-states.mjs')).addMafia(STATES, MUST_FIT);
(await import('./sweep/bunker-states.mjs')).addBunker(STATES, MUST_FIT);
(await import('./sweep/tlumach-states.mjs')).addTlumach(STATES, MUST_FIT);
(await import('./sweep/artist-states.mjs')).addArtist(STATES, MUST_FIT);
(await import('./sweep/web-states.mjs')).addWeb(STATES);

async function clickText(p, text) {
  const el = p.locator('button, [role="button"]', { hasText: text }).first();
  await el.click({ timeout: 3000 });
  await p.waitForTimeout(350);
}

/** The other states of Spy are in associations. */
async function spyWords(p) {
  await p.evaluate(`${store}.patchSetup({mode:'words'})`);
}

async function holdPad(p) {
  await p.waitForTimeout(950); // hand-over guard
  const pad = p.locator('.reveal-pad').first();
  const b = await pad.boundingBox();
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  // A tap opens the card on release (1.4: no press-and-hold).
  await p.mouse.down();
  await p.waitForTimeout(60);
  await p.mouse.up();
  await p.locator('.reveal-pad:not(.reveal-pad--strip)').waitFor({ state: 'detached', timeout: 2000 }); // the card is open, not its cover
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
    if (e.closest('.visually-hidden, .fit, [aria-hidden="true"]')) continue;
    if (e.scrollWidth > e.clientWidth + 2 && (st.overflow.includes('hidden') || st.overflowX === 'hidden' || st.overflowX === 'clip')) {
      out.push(`clipped text "${e.textContent.trim().slice(0, 40)}" (${e.className || e.tagName}) by ${e.scrollWidth - e.clientWidth}px`);
    }
    // Or cut by a parent: the words themselves reach past what the scroll containers show sideways.
    const range = document.createRange();
    range.selectNodeContents(e);
    const words = range.getBoundingClientRect();
    for (let n = e.parentElement; n && n !== document.body; n = n.parentElement) {
      if (!/(auto|scroll|hidden|clip)/.test(getComputedStyle(n).overflowX)) continue;
      const c = n.getBoundingClientRect();
      if (c.width && words.right > c.right + 2) out.push(`cut at the right "${e.textContent.trim().slice(0, 30)}" (${e.className || e.tagName}) by ${Math.round(words.right - c.right)}px`);
      break;
    }
    const r = e.getBoundingClientRect();
    if (r.right > vw + 1 ) out.push(`off-screen right "${e.textContent.trim().slice(0, 30)}" (${e.className || e.tagName}) by ${Math.round(r.right - vw)}px`);
  }
  // The controls at the bottom keep the margin of the page.
  for (const dock of scope.querySelectorAll('.dock')) {
    const edge = dock.getBoundingClientRect().right - parseFloat(getComputedStyle(dock).paddingRight);
    for (const e of dock.querySelectorAll('button, p')) {
      const over = e.getBoundingClientRect().right - edge;
      if (visible(e) && over > 1) out.push(`sticks out of the dock by ${Math.round(over)}px: "${e.textContent.trim().slice(0, 25)}"`);
    }
  }
  // A menu tile is a band of colour from edge to edge, meant to run under the status bar and the settings
  // button; what must stay clear is its text.
  const TILE = '.game-tile';
  // Decoration is skipped, but the tile's own words are drawn text (its label is on the button).
  const decor = (e) => !!e.closest('[aria-hidden="true"]') && !e.matches('.game-tile__name, .game-tile__players, .game-tile__unfinished');
  // Overlap: interactive controls and text blocks that intersect without one containing the other.
  const items = [...scope.querySelectorAll('button, a, input, textarea, select, [role="button"], h1, h2, h3, p, label, .game-tile span')].filter(
    (e) => visible(e) && !e.matches(TILE) && !decor(e),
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
        const fixedA = a.closest('.topbar, .bottombar, .dock, [class*="__bar"], .ed-summary, .sheet__head, .sheet__foot');
        const fixedB = b.closest('.topbar, .bottombar, .dock, [class*="__bar"], .ed-summary, .sheet__head, .sheet__foot');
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
      if (!visible(e) || e.matches(TILE) || decor(e) || !shownRect(e)) return false;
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

/** Text that keeps changing its place or size while nobody touches anything; a clock moves far less often. */
async function unrest() {
  const things = [...document.querySelectorAll('main *, .layer *')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()));
  const moves = new Map();
  let last = null;
  for (let i = 0; i < 12; i++) {
    await new Promise(requestAnimationFrame);
    const now = things.map((e) => {
      const r = e.getBoundingClientRect();
      return `${r.left},${r.top},${r.width},${r.height},${e.textContent}`;
    });
    if (last) now.forEach((v, k) => v !== last[k] && moves.set(k, (moves.get(k) ?? 0) + 1));
    last = now;
  }
  const k = [...moves].filter(([, n]) => n > 5).map(([i]) => i)[0];
  return k === undefined ? '' : `"${things[k].textContent.trim().slice(0, 30)}"`;
}

const browser = await chromium.launch({ channel: 'chrome' });
const report = [];
/** Viewports, a few at a time: each has its own browser context, so they cannot disturb one another. */
const PARALLEL = Number(list('jobs')?.[0] ?? 6);
const VPS = VIEWPORTS.filter((vp) => !SIZES || SIZES.includes(vp.name));
/** Every state sets itself up, so with few sizes the list of states is cut into parts instead. */
const WANTED = STATES.filter((st) => FILTER.test(st.id));
const PARTS = Math.max(1, Math.floor(PARALLEL / VPS.length));
const JOBS = VPS.flatMap((vp) => Array.from({ length: PARTS }, (_, k) => ({ vp, states: WANTED.filter((_s, i) => i % PARTS === k) })));
const worker = async () => {
  for (let job = JOBS.shift(); job; job = JOBS.shift()) {
    const { vp, states } = job;
    const ctx = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      isMobile: vp.mobile,
      hasTouch: vp.mobile,
      deviceScaleFactor: 1,
      reducedMotion: CALM ? 'reduce' : 'no-preference',
    });
    ctx.setDefaultTimeout(8000);
    const p = await ctx.newPage();
    if (STILL)
      await p.addInitScript(() => {
        let s = 1;
        window.__still = () => (s = 1);
        const next = () => {
          s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
          return (s ^ (s >>> 15)) >>> 0;
        };
        Math.random = () => next() / 2 ** 32;
        crypto.getRandomValues = (a) => {
          for (let i = 0; i < a.length; i++) a[i] = next();
          return a;
        };
      });
    const errors = [];
    p.on('pageerror', (e) => errors.push(String(e.message)));
    await p.goto(BASE, { timeout: 30_000 }); // the dev server may still be building the page
    await p.waitForSelector('main.screen');
    await p.waitForFunction(() => !!window.__shpyhun);
    const ins = INSETS ? insetsFor(vp) : null;
    /** A reload of the dev server takes the pretended insets away: put them back before every state. */
    const pretend = async () => {
      if (ins && !(await p.evaluate(() => !!document.getElementById('insets'))))
        await p.evaluate(
          (css) => document.head.append(Object.assign(document.createElement('style'), { id: 'insets', textContent: css })),
          `:root{--safe-t:${ins.t}px!important;--safe-b:${ins.b}px!important;--safe-l:${ins.l}px!important;--safe-r:${ins.r}px!important}`,
        );
    };
    for (const st of states) {
      const key = `${vp.name}-${st.id}`;
      let issues = [];
      try {
        await pretend();
        if (STILL) await p.evaluate(() => window.__still());
        await st.go(p);
        await p.waitForTimeout(st.id.startsWith('sheet') || st.id === 'leave' ? 450 : 300);
        issues = await p.evaluate(audit, [MUST_FIT.has(st.id), ins]);
        const restless = await p.evaluate(unrest);
        if (restless) issues.push(`never comes to rest: ${restless}`);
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
