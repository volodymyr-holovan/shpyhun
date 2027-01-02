// Every state of the app that a script can put on the screen: the layout sweep (scripts/layout-sweep.mjs)
// looks at them, the stress test (scripts/monkey.mjs) starts from them. The dev server exposes the app's
// own modules as window.__shpyhun (src/main.tsx).
/** Screens that must fit without vertical scrolling (the rest may scroll; the menu does, with nine games on the smallest phones). */
export const MUST_FIT = new Set(['home', 'home-resume', 'deal', 'card', 'card-long', 'round', 'round-clock', 'round-clock-long', 'round-away', 'round-over', 'vote', 'vote-spy', 'reveal', 'reveal-two', 'online-deal', 'online-card', 'online-wait', 'online-round', 'online-round-player', 'online-reveal', 'online-next', 'news-1', 'news-2', 'news-3', 'news-4', 'news-5', 'news-6']);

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
  { id: 'settings-reset', go: async (p) => { await p.evaluate(`(async()=>{const n=${nav};n.resetTo({name:'settings'})})()`); await p.getByRole('button', { name: 'Скинути все' }).click(); } },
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
  { id: 'round-course', go: async (p) => { await p.evaluate(spyAt('g=e.recordCheck(g,0)')); await p.waitForTimeout(400); await p.locator('.band .course').click(); await p.waitForTimeout(400); } },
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
/** All of them. Every other game keeps its states in a file of its own. */
export async function allStates() {
  if (STATES.done) return { STATES, MUST_FIT };
  STATES.done = true;
  (await import('./mafia-states.mjs')).addMafia(STATES, MUST_FIT);
  (await import('./bunker-states.mjs')).addBunker(STATES, MUST_FIT);
  (await import('./tlumach-states.mjs')).addTlumach(STATES, MUST_FIT);
  (await import('./artist-states.mjs')).addArtist(STATES, MUST_FIT);
  (await import('./telephone-states.mjs')).addTelephone(STATES, MUST_FIT);
  (await import('./justone-states.mjs')).addJustone(STATES, MUST_FIT);
  (await import('./codenames-states.mjs')).addCodenames(STATES, MUST_FIT);
  (await import('./balderdash-states.mjs')).addBalderdash(STATES, MUST_FIT);
  (await import('./fibs-states.mjs')).addFibs(STATES, MUST_FIT);
  (await import('./web-states.mjs')).addWeb(STATES);
  (await import('./menu-states.mjs')).addMenu(STATES);
  return { STATES, MUST_FIT };
}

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
