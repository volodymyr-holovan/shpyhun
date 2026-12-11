// «Бункер» states for scripts/layout-sweep.mjs (and anything else that drives the dev server).
// Every state is built with the app's own module instances (window.__shpyhun.bstore / bengine /
// boffline, exposed by src/main.tsx in dev builds), so it is a real game, dealt from the real modules.
//
// Wiring (one line in layout-sweep.mjs, after STATES and MUST_FIT are defined):
//   (await import('./sweep/bunker-states.mjs')).addBunker(STATES, MUST_FIT);

/** Build a game in the page: n players, then `steps` (JS over s = offline state, e = engine, o = offline). */
export const bunkerAt = (n, steps = '', setup = '{}') =>
  `(async()=>{const H=window.__shpyhun;const st=H.bstore,e=H.bengine,o=H.boffline,nav=H.nav;await st.loadBuiltins();st.endGame();st.patchSetup({count:${n},plan:'auto',names:undefined,speech:0,discussion:0,...${setup}});let s=st.newGame();const G=(f)=>{s={...s,game:f(s.game)}};const dealAll=()=>{G(e.startDeal);for(let i=0;i<s.game.n;i++){s=o.dealOpen(s);s=o.dealPass(s)}};const circle=()=>{s=o.circleStart(s);let k=0;while(s.game.phase==='turn'&&k++<40){if(s.game.round>1&&e.revealsDue(s.game,s.game.turn)>0){s=o.turnOpen(s);s=o.turnCommit(s,e.hiddenCats(s.game,s.game.turn).slice(0,e.revealsDue(s.game,s.game.turn)))}s=o.turnNext(s)}};const voteOut=(i=0)=>{if(s.game.phase==='word')G(e.openVote);if(s.game.phase==='discussion')G(e.openVote);G((g)=>e.exclude(g,g.vote.cand[i],Date.now()-6000));G((g)=>e.settle(g,Date.now()))};${steps};nav.resetTo({name:'bunker/home'});await new Promise((r)=>setTimeout(r,60));st.play.value=s;st.lastOut.value=null;nav.navigate({name:'bunker/game'})})()`;

/** Common journeys, as step strings. */
export const J = {
  briefing: '',
  deal: 'G(e.startDeal)',
  round1: 'dealAll()',
  public1: 'dealAll();s=o.circleStart(s)',
  discussion1: 'dealAll();circle()',
  // Quick plan (N ≤ 6): round 2 has the first vote and two reveals each.
  round2: 'dealAll();circle();G(e.nextRound)',
  cover2: 'dealAll();circle();G(e.nextRound);s=o.circleStart(s)',
  public2: 'dealAll();circle();G(e.nextRound);s=o.circleStart(s);s=o.turnOpen(s);s=o.turnCommit(s,e.hiddenCats(s.game,s.game.turn).slice(0,e.revealsDue(s.game,s.game.turn)))',
  discussion2: 'dealAll();circle();G(e.nextRound);circle()',
  vote2: 'dealAll();circle();G(e.nextRound);circle();G(e.openVote)',
};

const pad = async (p) => {
  await p.waitForTimeout(550); // the hand-over guard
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
  await p.getByRole('button', { name }).first().click({ timeout: 3000 });
  await p.waitForTimeout(400);
};
const then = (...fns) => async (p) => {
  for (const f of fns) await f(p);
};
const cleanup = async (p) =>
  p.evaluate(`(async()=>{const st=window.__shpyhun.bstore;st.endGame();st.setAdult(false);st.patchSetup({count:6,names:undefined,speech:0,discussion:0})})()`);

/** Every Bunker screen and sheet. */
export const BUNKER_STATES = [
  { id: 'bk-menu-tile', go: async (p) => p.evaluate(`(async()=>{window.__shpyhun.nav.resetTo({name:'menu'})})()`) },
  { id: 'bk-home', go: then(cleanup, nav('')) },
  { id: 'bk-home-resume', go: run(bunkerAt(8, J.round2)), after: cleanup },
  { id: 'bk-setup', go: then(cleanup, nav('bunker/setup')) },
  {
    id: 'bk-setup-16',
    go: then(run(`(async()=>{const st=window.__shpyhun.bstore;st.setAdult(true);st.patchSetup({count:16,plan:'full',speech:45,discussion:120})})()`), nav('bunker/setup')),
    after: cleanup,
  },
  { id: 'bk-sheet-names', go: then(nav('bunker/setup'), run(`(async()=>{const st=window.__shpyhun.bstore;st.patchSetup({names:true})})()`), clickName(/^Імена/)), after: cleanup },
  { id: 'bk-sheet-plan', go: then(nav('bunker/setup'), clickName(/^Гра/)) },
  { id: 'bk-sheet-timers', go: then(nav('bunker/setup'), clickName(/^Таймери/)) },
  { id: 'bk-sheet-modules', go: then(nav('bunker/setup'), clickName(/^Модулі/)) },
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
  { id: 'bk-pager', go: run(bunkerAt(8, J.discussion1 + ';s=o.recheck(s,3)')), after: cleanup },
  { id: 'bk-pager-full', go: run(bunkerAt(6, J.discussion2 + ';voteOut(0);G(e.afterExclusion);circle()')), after: cleanup },
  { id: 'bk-board', go: then(run(bunkerAt(6, J.discussion2)), clickName('Дошка')), after: cleanup },
  { id: 'bk-whose', go: then(run(bunkerAt(8, J.discussion1)), clickName('Моє досьє')), after: cleanup },
  { id: 'bk-recheck', go: then(run(bunkerAt(8, J.discussion1)), clickName('Моє досьє'), clickName(/^№ 03/)), after: cleanup },
  { id: 'bk-recheck-open', go: then(run(bunkerAt(8, J.discussion1)), clickName('Моє досьє'), clickName(/^№ 03/), pad), after: cleanup },
  { id: 'bk-vote', go: run(bunkerAt(6, J.vote2)), after: cleanup },
  { id: 'bk-vote-16', go: run(bunkerAt(16, J.discussion1 + ';G(e.nextRound);circle();G(e.openVote);s={...s,hands:s.game.vote.cand.map((_,i)=>i%5)}', "{plan:'full'}")), after: cleanup },
  { id: 'bk-vote-10', go: run(bunkerAt(10, J.discussion1 + ';G(e.nextRound);circle();G(e.openVote);s={...s,hands:s.game.vote.cand.map((_,i)=>i===2?4:1)}', "{plan:'full'}")), after: cleanup },
  { id: 'bk-word', go: run(bunkerAt(12, J.discussion1 + ';G(e.nextRound);circle();voteOut(0);G(e.afterExclusion);G(e.nextRound);circle();G(e.openWord)', "{plan:'full'}")), after: cleanup },
  { id: 'bk-tie', go: run(bunkerAt(6, J.vote2 + ';G((g)=>e.recordTally(g,g.vote.cand.map((_,i)=>i<2?2:0)))')), after: cleanup },
  { id: 'bk-lot', go: run(bunkerAt(6, J.vote2 + ';G((g)=>e.recordTally(g,g.vote.cand.map((_,i)=>i<2?2:0)));G(e.revote);G((g)=>e.recordTally(g,[3,3]));G((g)=>e.drawLot(g,g.vote.tie[1]))')), after: cleanup },
  { id: 'bk-excluded-pending', go: run(bunkerAt(6, J.vote2 + ';G((g)=>e.exclude(g,g.vote.cand[1],Date.now()+600000))')), after: cleanup },
  { id: 'bk-excluded', go: run(bunkerAt(6, J.vote2 + ';G((g)=>e.exclude(g,g.vote.cand[1],Date.now()-6000));G((g)=>e.settle(g,Date.now()))')), after: cleanup },
  { id: 'bk-finale-0', go: run(bunkerAt(12, J.briefing + ';dealAll();G(e.finishNow)')), after: cleanup },
  { id: 'bk-finale-trait', go: then(run(bunkerAt(6, J.briefing + ';dealAll();circle();G(e.finishNow);G(e.finaleNext)')), clickName('Відкрити')), after: cleanup },
  { id: 'bk-finale-threat', go: then(run(bunkerAt(6, J.briefing + ';dealAll();circle();G(e.finishNow);for(let k=0;k<=e.inCount(s.game);k++)G(e.finaleNext)')), clickName('Відкрити загрозу')), after: cleanup },
  { id: 'bk-finale-close', go: run(bunkerAt(6, J.discussion2 + ';voteOut(0);G(e.finishNow);for(let k=0;k<20;k++)G(e.finaleNext)')), after: cleanup },
  { id: 'bk-game-menu', go: then(run(bunkerAt(8, J.discussion1)), async (p) => p.locator('.bk-band__end').first().click(), async (p) => p.waitForTimeout(400)), after: cleanup },
  { id: 'bk-leave', go: then(run(bunkerAt(8, J.deal)), async (p) => p.waitForTimeout(250), async (p) => p.evaluate(`window.__shpyhun.nav.goBack()`)), after: cleanup },
];

/** Screens that must fit without vertical scrolling (concept 09 §9.1). Board, library, rules may scroll. */
export const BUNKER_MUST_FIT = BUNKER_STATES.map((s) => s.id).filter(
  // Setup fits at 320 × 568 portrait (checked there); like Spy's, it may scroll in landscape.
  (id) => !['bk-board', 'bk-library', 'bk-rules', 'bk-setup', 'bk-setup-16', 'bk-sheet-names', 'bk-sheet-modules', 'bk-whose', 'bk-game-menu', 'bk-menu-tile'].includes(id),
);

/** Add the Bunker states to a sweep's STATES and MUST_FIT. */
export function addBunker(states, mustFit) {
  // The Bunker part of the dev hook is attached after an async import (src/main.tsx): wait for it,
  // so a state that runs right after a reload does not race it.
  const ready = (p) => p.waitForFunction(() => window.__shpyhun?.bstore, null, { timeout: 15000 });
  states.push(...BUNKER_STATES.map((st) => ({ ...st, go: async (p) => (await ready(p), st.go(p)) })));
  for (const id of BUNKER_MUST_FIT) mustFit.add(id);
}
