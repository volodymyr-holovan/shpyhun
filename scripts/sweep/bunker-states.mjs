// «Бункер» states for scripts/layout-sweep.mjs (and anything else that drives the dev server).
// Every state is built with the app's own module instances (window.__shpyhun.bstore / bengine /
// boffline, exposed by src/main.tsx in dev builds), so it is a real game, dealt from the real modules.
//
// Wiring (one line in layout-sweep.mjs, after STATES and MUST_FIT are defined):
//   (await import('./sweep/bunker-states.mjs')).addBunker(STATES, MUST_FIT);

/** Build a game in the page: n players, then `steps` (JS over s = offline state, e = engine, o = offline). */
export const bunkerAt = (n, steps = '', setup = '{}') =>
  `(async()=>{const H=window.__shpyhun;const st=H.bstore,e=H.bengine,o=H.boffline,nav=H.nav;await st.loadBuiltins();st.endGame();st.patchSetup({count:${n},plan:'auto',names:undefined,speech:0,discussion:0,...${setup}});let s=st.newGame();const G=(f)=>{s={...s,game:f(s.game)}};const dealAll=()=>{G(e.startDeal);for(let i=0;i<s.game.n;i++){s=o.dealOpen(s);s=o.dealPass(s)}};const circle=()=>{s=o.circleStart(s);let k=0;while(s.game.phase==='turn'&&k++<40){if(s.game.round>1&&e.revealsDue(s.game,s.game.turn)>0){s=o.turnOpen(s);s=o.turnCommit(s,e.hiddenCats(s.game,s.game.turn).slice(0,e.revealsDue(s.game,s.game.turn)))}s=o.turnNext(s)}};const voteOut=(i=0)=>{if(s.game.phase==='discussion')G(e.openVote);G((g)=>e.exclude(g,g.vote.cand[i]));G(e.settle)};const tie=(m)=>G((g)=>e.recordTally(g,g.vote.cand.map((_,i)=>i<m?1:0)));const finale=(k,who)=>{if(!s.game.finale)G(e.finishNow);while(e.finaleScene(s.game).k!==k){if(who&&e.finaleScene(s.game).k==='threat')G((g)=>e.takeThreat(g,who(g)));G(e.finaleNext)}};${steps};nav.resetTo({name:'bunker/home'});await new Promise((r)=>setTimeout(r,60));st.play.value=s;nav.navigate({name:'bunker/game'})})()`;

/** Common journeys, as step strings. */
export const J = {
  briefing: '',
  deal: 'G(e.startDeal)',
  round1: 'dealAll()',
  public1: 'dealAll();s=o.circleStart(s)',
  discussion1: 'dealAll();circle()',
  // Quick plan (up to 6 and from 10): round 2 has the first vote and two reveals each.
  round2: 'dealAll();circle();G(e.nextRound)',
  cover2: 'dealAll();circle();G(e.nextRound);s=o.circleStart(s)',
  public2: 'dealAll();circle();G(e.nextRound);s=o.circleStart(s);s=o.turnOpen(s);s=o.turnCommit(s,e.hiddenCats(s.game,s.game.turn).slice(0,e.revealsDue(s.game,s.game.turn)))',
  discussion2: 'dealAll();circle();G(e.nextRound);circle()',
  vote2: 'dealAll();circle();G(e.nextRound);circle();G(e.openVote)',
};

const pad = async (p) => {
  await p.waitForTimeout(950); // the hand-over guard
  const b = await p.locator('.reveal-pad').first().boundingBox();
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await p.mouse.down();
  await p.waitForTimeout(60);
  await p.mouse.up();
  await p.waitForTimeout(300);
};
const run = (code) => async (p) => {
  await p.evaluate(code);
  await p.waitForTimeout(350);
};
const nav = (route) => async (p) => {
  await p.evaluate(`(async()=>{const H=window.__shpyhun;await H.bstore.loadBuiltins();H.nav.resetTo({name:'bunker/home'});${route ? `H.nav.navigate({name:'${route}'})` : ''}})()`);
  await p.waitForTimeout(350);
};
const clickName = (name) => async (p) => {
  // A button that has just come up sleeps for a moment; the click waits for it.
  await p.getByRole('button', { name }).first().click({ timeout: 3000 });
  await p.waitForTimeout(400);
};
const then = (...fns) => async (p) => {
  for (const f of fns) await f(p);
};
const cleanup = async (p) =>
  p.evaluate(`(async()=>{const st=window.__shpyhun.bstore;st.endGame();st.setAdult(false);st.patchSetup({count:6,names:undefined,speech:0,discussion:0})})()`);

/** An online Bunker room from a still preview (src/games/bunker/online/screens/preview.ts), built with the real rules. */
const online = (state, ...after) => async (p) => {
  await p.evaluate(`(async()=>{const m=await import('/src/games/bunker/online/screens/preview.ts');await m.showBunkerOnline(${JSON.stringify(state)})})()`);
  await p.waitForTimeout(350);
  for (const f of after) await f(p);
};
/** The ⋯ of the band. */
const menu = clickName('Меню гри');

/** Every online scene, as an admin or a player, with 4 to 16 at the table. */
const ONLINE_STATES = [
  { id: 'bk-on-entry', go: online({ net: 'idle' }) },
  { id: 'bk-on-searching', go: online({ net: 'searching' }) },
  { id: 'bk-on-lobby', go: online({ admin: true }) },
  { id: 'bk-on-lobby-16', go: online({ players: 16, timers: true }) },
  { id: 'bk-on-lobby-ballot', go: online({ admin: true }, clickName(/^Голосуємо/)) },
  { id: 'bk-on-briefing', go: online({ at: 'briefing', admin: true, players: 16 }) },
  { id: 'bk-on-deal', go: online({ at: 'deal', seat: 2 }) },
  { id: 'bk-on-dossier', go: online({ at: 'deal', seat: 2 }, pad), release: true },
  { id: 'bk-on-ready', go: online({ at: 'ready', admin: true, players: 16 }) },
  { id: 'bk-on-round', go: online({ at: 'round', admin: true }) },
  { id: 'bk-on-public', go: online({ at: 'public', timers: true }) },
  { id: 'bk-on-picker-cover', go: online({ at: 'picker' }) },
  { id: 'bk-on-picker', go: online({ at: 'picker', admin: true }, pad), release: true },
  { id: 'bk-on-picking', go: online({ at: 'picking', admin: true, players: 8 }) },
  { id: 'bk-on-public2', go: online({ at: 'public2', admin: true, timers: true, seat: 3 }) },
  { id: 'bk-on-pager', go: online({ at: 'discussion', admin: true, timers: true, players: 8 }) },
  { id: 'bk-on-mine', go: online({ at: 'discussion' }, clickName('Моє досьє')) },
  { id: 'bk-on-mine-open', go: online({ at: 'discussion' }, clickName('Моє досьє'), pad), release: true },
  { id: 'bk-on-board', go: online({ at: 'discussion', players: 8 }, clickName('Що відкрито')) },
  { id: 'bk-on-vote', go: online({ at: 'ballot', admin: true }) },
  { id: 'bk-on-vote-16', go: online({ at: 'ballot', admin: true, players: 16 }) },
  { id: 'bk-on-vote-open-16', go: online({ at: 'ballot', players: 16, open: true }) },
  { id: 'bk-on-vote-close', go: online({ at: 'ballot', admin: true, players: 16 }, clickName('Рахуємо голоси')) },
  { id: 'bk-on-result', go: online({ at: 'result', admin: true, players: 12 }) },
  { id: 'bk-on-zero', go: online({ at: 'zero', admin: true, players: 16 }) },
  { id: 'bk-on-tie', go: online({ at: 'tie', admin: true }) },
  { id: 'bk-on-defence', go: online({ at: 'defence', admin: true, timers: true }) },
  { id: 'bk-on-lot', go: online({ at: 'lot', admin: true }) },
  { id: 'bk-on-pending', go: online({ at: 'pending', admin: true }) },
  { id: 'bk-on-excluded', go: online({ at: 'excluded', admin: true }) },
  { id: 'bk-on-finale', go: online({ at: 'finale', players: 16 }) },
  { id: 'bk-on-trait', go: online({ at: 'trait', admin: true }) },
  { id: 'bk-on-threat', go: online({ at: 'threat', admin: true }) },
  { id: 'bk-on-took', go: online({ at: 'took', seat: 3 }) },
  { id: 'bk-on-close', go: online({ at: 'close', admin: true }) },
  { id: 'bk-on-lost', go: online({ at: 'discussion', admin: true, timers: true, line: 'lost' }) },
  { id: 'bk-on-line', go: online({ at: 'round', line: 'host' }) },
  { id: 'bk-on-waiting', go: online({ at: 'discussion', seated: false }) },
  { id: 'bk-on-admin', go: online({ at: 'discussion', admin: true, timers: true, players: 16 }, menu) },
  { id: 'bk-on-person', go: online({ at: 'round', admin: true }, menu, async (p) => p.locator('.sheet .people button').nth(2).click(), async (p) => p.waitForTimeout(400)) },
];

/** Every Bunker screen and sheet. */
export const BUNKER_STATES = [
  { id: 'bk-menu-tile', go: async (p) => p.evaluate(`(async()=>{window.__shpyhun.nav.resetTo({name:'menu'})})()`) },
  { id: 'bk-home', go: then(cleanup, nav('')) },
  { id: 'bk-home-resume', go: then(run(bunkerAt(8, J.round2)), nav('')), after: cleanup },
  { id: 'bk-setup', go: then(cleanup, nav('bunker/setup')) },
  {
    id: 'bk-setup-16',
    go: then(run(`(async()=>{const st=window.__shpyhun.bstore;st.setAdult(true);st.patchSetup({count:16,plan:'full',speech:45,discussion:120})})()`), nav('bunker/setup')),
    after: cleanup,
  },
  { id: 'bk-sheet-names', go: then(nav('bunker/setup'), run(`(async()=>{const st=window.__shpyhun.bstore;st.patchSetup({names:true})})()`), clickName(/^Граємо|^Грають|^Оберіть/)), after: cleanup },
  { id: 'bk-sheet-plan', go: then(nav('bunker/setup'), clickName(/^У грі/)) },
  { id: 'bk-sheet-timers', go: then(nav('bunker/setup'), clickName(/^Говоримо/)) },
  { id: 'bk-sheet-modules', go: then(nav('bunker/setup'), clickName(/^Картки/)) },
  { id: 'bk-rules', go: nav('bunker/rules') },
  { id: 'bk-library', go: nav('bunker/library') },
  { id: 'bk-briefing', go: run(bunkerAt(8, J.briefing)), after: cleanup },
  { id: 'bk-briefing-16', go: run(bunkerAt(16, J.briefing, "{plan:'full'}")), after: cleanup },
  { id: 'bk-deal', go: run(bunkerAt(8, J.deal)), after: cleanup },
  { id: 'bk-dossier', go: then(run(bunkerAt(8, J.deal)), pad), after: cleanup },
  { id: 'bk-deal-hidden', go: run(bunkerAt(8, 'G(e.startDeal);s=o.dealOpen(s);s=o.dealHide(s)')), after: cleanup },
  { id: 'bk-round1', go: run(bunkerAt(8, J.round1)), after: cleanup },
  { id: 'bk-public1', go: run(bunkerAt(8, J.public1)), after: cleanup },
  { id: 'bk-round2', go: run(bunkerAt(6, J.round2 + ';s=o.recheck(s,2);s=o.recheck(s,4);s=o.recheck(s,5)')), after: cleanup },
  { id: 'bk-cover2', go: run(bunkerAt(6, J.cover2)), after: cleanup },
  { id: 'bk-picker', go: then(run(bunkerAt(6, J.cover2)), pad), after: cleanup },
  { id: 'bk-turn-hidden', go: run(bunkerAt(6, J.cover2 + ';s=o.turnOpen(s);s=o.turnHide(s)')), after: cleanup },
  { id: 'bk-public2', go: run(bunkerAt(6, J.public2)), after: cleanup },
  { id: 'bk-course', go: then(run(bunkerAt(8, J.discussion1)), async (p) => p.locator('.band .course').click(), async (p) => p.waitForTimeout(400)), after: cleanup },
  { id: 'bk-pager', go: run(bunkerAt(8, J.discussion1 + ';s=o.recheck(s,3)')), after: cleanup },
  { id: 'bk-pager-full', go: run(bunkerAt(6, J.discussion2 + ';voteOut(0);G(e.afterExclusion);circle()')), after: cleanup },
  { id: 'bk-board', go: then(run(bunkerAt(6, J.discussion2)), clickName('Що відкрито')), after: cleanup },
  { id: 'bk-whose', go: then(run(bunkerAt(8, J.discussion1)), clickName('Моє досьє')), after: cleanup },
  { id: 'bk-recheck', go: then(run(bunkerAt(8, J.discussion1)), clickName('Моє досьє'), clickName(/^№\s3/)), after: cleanup },
  { id: 'bk-recheck-open', go: then(run(bunkerAt(8, J.discussion1)), clickName('Моє досьє'), clickName(/^№\s3/), pad), after: cleanup },
  { id: 'bk-pager-clock', go: run(bunkerAt(8, J.discussion1, '{discussion:180}')), after: cleanup },
  { id: 'bk-vote', go: run(bunkerAt(6, J.vote2)), after: cleanup },
  { id: 'bk-vote-16', go: run(bunkerAt(16, J.vote2)), after: cleanup },
  { id: 'bk-vote-count', go: then(run(bunkerAt(6, J.vote2)), clickName('Рахуємо до трьох')), after: cleanup },
  { id: 'bk-vote-pick', go: then(run(bunkerAt(6, J.vote2)), clickName('Рахуємо до трьох'), async (p) => p.waitForTimeout(3600)), after: cleanup },
  { id: 'bk-vote-pick-16', go: then(run(bunkerAt(16, J.vote2)), clickName('Рахуємо до трьох'), async (p) => p.waitForTimeout(3600)), after: cleanup },
  { id: 'bk-vote-even', go: then(run(bunkerAt(9, J.vote2, "{plan:'quick'}")), clickName('Рахуємо до трьох'), async (p) => p.waitForTimeout(3600), clickName('Порівну')), after: cleanup },
  { id: 'bk-tie', go: run(bunkerAt(6, J.vote2 + ';tie(3)')), after: cleanup },
  { id: 'bk-tie-word', go: then(run(bunkerAt(6, J.vote2 + ';tie(2)', '{speech:30}')), clickName('Дати слово')), after: cleanup },
  { id: 'bk-tie-again', go: run(bunkerAt(6, J.vote2 + ';tie(2);G(e.revote);tie(2)')), after: cleanup },
  { id: 'bk-lot', go: run(bunkerAt(6, J.vote2 + ';tie(2);G(e.revote);tie(2);G((g)=>e.drawLot(g,g.vote.tie[1]))')), after: cleanup },
  { id: 'bk-excluded-pending', go: run(bunkerAt(6, J.vote2 + ';G((g)=>e.exclude(g,g.vote.cand[1]))')), after: cleanup },
  { id: 'bk-excluded', go: run(bunkerAt(6, J.vote2 + ';voteOut(1)')), after: cleanup },
  { id: 'bk-finale-in', go: run(bunkerAt(6, J.vote2 + ';voteOut(0);finale("in")')), after: cleanup },
  { id: 'bk-finale-in-16', go: run(bunkerAt(16, 'dealAll();finale("in")')), after: cleanup },
  { id: 'bk-finale-last', go: run(bunkerAt(6, J.discussion2 + ';finale("last")')), after: cleanup },
  { id: 'bk-finale-last-all', go: run(bunkerAt(12, 'dealAll();finale("last")')), after: cleanup },
  { id: 'bk-finale-threat', go: run(bunkerAt(6, J.vote2 + ';voteOut(0);finale("threat")')), after: cleanup },
  { id: 'bk-finale-threat-16', go: run(bunkerAt(16, J.discussion1 + ';finale("threat")')), after: cleanup },
  { id: 'bk-finale-story', go: run(bunkerAt(6, J.vote2 + ';voteOut(0);finale("story",(g)=>e.inSeats(g)[1])')), after: cleanup },
  { id: 'bk-game-menu', go: then(run(bunkerAt(8, J.discussion1)), menu), after: cleanup },
  { id: 'bk-leave', go: then(run(bunkerAt(8, J.deal)), async (p) => p.waitForTimeout(250), async (p) => p.evaluate(`window.__shpyhun.nav.goBack()`)), after: cleanup },
  ...ONLINE_STATES,
];

/** Screens that must fit without vertical scrolling (concept 09 §9.1). Board, library, rules may scroll. */
export const BUNKER_MUST_FIT = BUNKER_STATES.map((s) => s.id).filter(
  // Setup fits at 320 × 568 portrait (checked there); like Spy's, it may scroll in landscape.
  (id) => !['bk-board', 'bk-vote-even', 'bk-library', 'bk-rules', 'bk-setup', 'bk-setup-16', 'bk-sheet-names', 'bk-sheet-modules', 'bk-whose', 'bk-game-menu', 'bk-menu-tile', 'bk-on-entry', 'bk-on-lobby', 'bk-on-lobby-16', 'bk-on-lobby-ballot', 'bk-on-board', 'bk-on-admin'].includes(id),
);

/** Add the Bunker states to a sweep's STATES and MUST_FIT. */
export function addBunker(states, mustFit) {
  // The Bunker part of the dev hook is attached after an async import (src/main.tsx): wait for it,
  // so a state that runs right after a reload does not race it.
  const ready = (p) => p.waitForFunction(() => window.__shpyhun?.bstore, null, { timeout: 15000 });
  states.push(...BUNKER_STATES.map((st) => ({ ...st, go: async (p) => (await ready(p), st.go(p)) })));
  for (const id of BUNKER_MUST_FIT) mustFit.add(id);
}
