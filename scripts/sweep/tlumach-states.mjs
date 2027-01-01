// Alias states for scripts/layout-sweep.mjs, built with the app's own modules
// (window.__shpyhun.tstore / tengine, exposed by src/main.tsx in dev builds).

const SIX = "['Восьминоги','Команда Олени','Їжаки','Вареники','Метелики','Пінгвіни']";
const TWO = "['Восьминоги','Їжаки']";
/** Twelve people dealt into six teams, or eight into two. */
const PEOPLE = "['Оля','Тарас','Ліза','Максим','Олександра','Іван','Соломія','Юрко','Бабуся Ганна','Дмитро','Катя','Петро']";

/** Put a game on screen: teams, then `steps` (JS over g = the game, e = engine, w = a word maker). */
const at = (steps = '', teams = SIX, cfg = '{}', people = 0) => async (p) => {
  await p.waitForFunction(() => window.__shpyhun?.tstore, null, { timeout: 15000 });
  await p.evaluate(`(async()=>{const H=window.__shpyhun;const st=H.tstore,e=H.tengine,nav=H.nav;await st.loadWords();
    const words=['буря у склянці','кавун','відповідальність','парасолька','холодильник','хитрий лис','їжак','перекотиполе','ґудзик','танцювати','недосип','черепаха'];let k=0;const w=()=>words[k++%words.length];
    let g=e.createGame(${teams},{sec:60,target:30,penalty:true,lastWord:'all',levels:['easy','normal'],...${cfg}},0,${people} ? ${teams}.map((_,i)=>${PEOPLE}.slice(0,${people}).filter((_,j)=>j%${teams}.length===i)) : null);
    const play=(ok=3,skip=1,to=0)=>{g=e.start(g,w);for(let i=0;i<ok;i++)g=e.answer(g,'ok',60000-i*4000,w);for(let i=0;i<skip;i++)g=e.answer(g,'skip',40000-i*3000,w);g=e.timeUp(g,5000);if(g.phase==='last')g=e.takeLast(g,to);g=e.commit(g)};
    ${steps};
    nav.resetTo({name:'tlumach/home'});await new Promise((r)=>setTimeout(r,60));st.play.value=g;st.syncClock();nav.navigate({name:'tlumach/game'})})()`);
  await p.waitForTimeout(700);
};
/** The same with a hat of 30 words: `guess(n)` plays a turn that takes n of them out. */
const hatAt = (steps = '', teams = SIX, people = 0) => async (p) => {
  await p.waitForFunction(() => window.__shpyhun?.tstore, null, { timeout: 15000 });
  await p.evaluate(`(async()=>{const H=window.__shpyhun;const st=H.tstore,e=H.tengine,nav=H.nav;await st.loadWords();
    const hat=['буря у склянці','кавун','відповідальність','парасолька','холодильник','хитрий лис','їжак','перекотиполе','ґудзик','танцювати','недосип','черепаха','сусід','дедлайн','гойдалка','робити з мухи слона','пробка','ностальгія','вагатися','свічка','міст','пелюстка','ліхтар','скарб','ковдра','рецепт','шепотіти','підвал','корок','вареник'];
    let g=e.createGame(${teams},{sec:60,target:30,penalty:true,lastWord:'off',levels:['easy','normal']},0,${people} ? ${teams}.map((_,i)=>${PEOPLE}.slice(0,${people}).filter((_,j)=>j%${teams}.length===i)) : null,new Map(),hat);
    const w=(from)=>from[0];
    const turn=(ok,skip=0)=>{g=e.start(g,w);for(let i=0;i<skip&&g.phase==='turn';i++)g=e.answer(g,'skip',58000-i*2000,w);for(let i=0;i<ok&&g.phase==='turn';i++)g=e.answer(g,'ok',50000-i*1500,w);if(g.phase==='turn')g=e.timeUp(g,5000)};
    const guess=(ok,skip)=>{turn(ok,skip);g=e.commit(g)};
    const stage=(n)=>{while(g.phase!=='end'&&g.hat.stage<n)guess(5+g.pos*2%4)};
    ${steps};
    nav.resetTo({name:'tlumach/home'});await new Promise((r)=>setTimeout(r,60));st.play.value=g;st.syncClock();nav.navigate({name:'tlumach/game'})})()`);
  await p.waitForTimeout(700);
};
const nav = (route, setup = '{}') => async (p) => {
  await p.waitForFunction(() => window.__shpyhun?.tstore, null, { timeout: 15000 });
  await p.evaluate(`(async()=>{const H=window.__shpyhun;await H.tstore.loadWords();H.tstore.patchSetup({teams:${SIX},levels:['easy','normal'],sec:60,target:'auto',penalty:true,lastWord:'all',squads:null,hat:false,hatSize:'auto',...${setup}});H.nav.resetTo({name:'tlumach/home'});${route ? `H.nav.navigate({name:'${route}'})` : ''}})()`);
  await p.waitForTimeout(350);
};
const click = (name) => async (p) => {
  await p.getByRole('button', { name }).first().click({ timeout: 3000 });
  await p.waitForTimeout(400);
};
const then = (...fns) => async (p) => {
  for (const f of fns) await f(p);
};
/** The clock stands still in a still picture: the turn is covered only when the state asks for it. */
const cleanup = async (p) => p.evaluate(`window.__shpyhun.tstore.endGame()`);

const SPLIT = `{squads:${SIX}.map((_,i)=>${PEOPLE}.filter((_,j)=>j%6===i))}`;
const LATER = 'for(let r=0;r<6;r++)play(3,1,0)';
export const TLUMACH_STATES = [
  { id: 'tl-home', go: nav() },
  { id: 'tl-home-resume', go: then(at('play()'), async (p) => p.evaluate(`window.__shpyhun.nav.resetTo({name:'tlumach/home'})`)), after: cleanup },
  { id: 'tl-setup', go: nav('tlumach/setup') },
  { id: 'tl-setup-all', go: nav('tlumach/setup', "{levels:['hard'],target:50,sec:90,penalty:false,lastWord:'off'}") },
  { id: 'tl-setup-split', go: nav('tlumach/setup', SPLIT) },
  { id: 'tl-setup-teams', go: then(nav('tlumach/setup'), click(/^Грають/)) },
  { id: 'tl-setup-rename', go: then(nav('tlumach/setup'), click(/^Грають/), click(/Змінити назву$/)) },
  { id: 'tl-setup-squads', go: then(nav('tlumach/setup', SPLIT), click(/^Восьминоги/)) },
  { id: 'tl-setup-people', go: then(nav('tlumach/setup'), click(/^Хто з ким/)) },
  { id: 'tl-setup-words', go: then(nav('tlumach/setup', "{levels:['easy']}"), click(/^Слова/)) },
  { id: 'tl-setup-time', go: then(nav('tlumach/setup'), click(/^На хід/)) },
  { id: 'tl-setup-target', go: then(nav('tlumach/setup'), click(/^Граємо до/)) },
  { id: 'tl-setup-penalty', go: then(nav('tlumach/setup'), click(/^Пропуск/)) },
  { id: 'tl-setup-last', go: then(nav('tlumach/setup', "{lastWord:'own'}"), click(/^Останнє слово/)) },
  { id: 'tl-setup-mode', go: then(nav('tlumach/setup'), click(/^Гра/)) },
  { id: 'tl-setup-hat', go: nav('tlumach/setup', '{hat:true,penalty:false}') },
  { id: 'tl-setup-hat-size', go: then(nav('tlumach/setup', '{hat:true}'), click(/^У капелюсі/)) },
  { id: 'tl-hat-ready', go: hatAt(), after: cleanup },
  { id: 'tl-hat-ready-split', go: hatAt('', TWO, 8), after: cleanup },
  { id: 'tl-hat-later', go: hatAt('guess(5);guess(6,2)', SIX, 12), after: cleanup },
  { id: 'tl-hat-gestures', go: hatAt('stage(1)', TWO), after: cleanup },
  { id: 'tl-hat-gestures-later', go: hatAt('stage(1);guess(4);guess(3)'), after: cleanup },
  { id: 'tl-hat-one-word', go: hatAt('stage(2)', SIX, 12), after: cleanup },
  { id: 'tl-hat-last-word', go: hatAt('guess(20);g=e.start(g,w);for(let i=0;i<9;i++)g=e.answer(g,"ok",50000-i*4000,w)', TWO), after: cleanup },
  { id: 'tl-hat-review', go: hatAt('guess(4);turn(6,2);g=e.mark(g,3)'), after: cleanup },
  { id: 'tl-hat-review-empty', go: hatAt('guess(20);turn(12)', TWO), after: cleanup },
  { id: 'tl-hat-end', go: hatAt('stage(3)', TWO), after: cleanup },
  { id: 'tl-hat-tie', go: hatAt("stage(2);g={...g,phase:'end',order:[0,3],scores:[19,12,9,19,14,17],turn:null,pos:0}"), after: cleanup },
  { id: 'tl-rules', go: nav('tlumach/rules') },
  { id: 'tl-ready', go: at(), after: cleanup },
  { id: 'tl-ready-two', go: at('', TWO), after: cleanup },
  { id: 'tl-ready-split', go: at('', TWO, '{}', 8), after: cleanup },
  { id: 'tl-ready-split-later', go: at(`${LATER};g={...g,scores:[21,28,19,22,30,12]}`, SIX, '{}', 12), after: cleanup },
  { id: 'tl-ready-later', go: at(`${LATER};g={...g,scores:[31,28,19,22,30,12]}`), after: cleanup },
  { id: 'tl-ready-extra', go: at('g={...g,extra:true,round:7,order:[0,4],scores:[31,28,19,22,31,12]}'), after: cleanup },
  { id: 'tl-course', go: then(at(`${LATER};g={...g,scores:[31,28,19,22,30,12]}`), async (p) => p.locator('.band .course').click(), async (p) => p.waitForTimeout(400)), after: cleanup },
  { id: 'tl-count', go: then(at(), click('Почати хід')), after: cleanup },
  { id: 'tl-turn', go: at("g=e.start(g,()=>'кавун')"), after: cleanup },
  { id: 'tl-turn-long', go: at("g=e.start(g,()=>'працездатність')"), after: cleanup },
  { id: 'tl-turn-phrase', go: at("g=e.start(g,()=>'робити з мухи слона')"), after: cleanup },
  { id: 'tl-covered', go: at("g=e.cover(e.start(g,w),41000)"), after: cleanup },
  { id: 'tl-last', go: at("g=e.timeUp(e.start(g,()=>'робити з мухи слона'),5000)"), after: cleanup },
  { id: 'tl-last-two', go: at("g=e.timeUp(e.start(g,()=>'перекотиполе'),5000)", TWO), after: cleanup },
  { id: 'tl-last-who', go: at("g=e.cover(e.timeUp(e.start(g,w),5000),0)"), after: cleanup },
  { id: 'tl-last-own', go: at("g=e.timeUp(e.start(g,()=>'робити з мухи слона'),5000)", SIX, "{lastWord:'own'}"), after: cleanup },
  { id: 'tl-last-own-who', go: at("g=e.cover(e.timeUp(e.start(g,w),5000),0)", SIX, "{lastWord:'own'}"), after: cleanup },
  { id: 'tl-review-own', go: at("g=e.start(g,w);g=e.answer(g,'ok',50000,w);g=e.takeLast(e.timeUp(g,5000),-1)", TWO, "{lastWord:'own'}"), after: cleanup },
  { id: 'tl-review', go: at("g=e.start(g,w);for(let i=0;i<9;i++)g=e.answer(g,i%4===3?'skip':'ok',50000-i*4000,w);g=e.mark(e.takeLast(e.timeUp(g,5000),3),1)"), after: cleanup },
  { id: 'tl-review-late', go: at("g=e.start(g,w);g=e.answer(g,'ok',50000,w);g=e.timeUp(g,5000)", TWO, "{lastWord:'off'}"), after: cleanup },
  { id: 'tl-review-empty', go: at('g=e.timeUp(e.start(g,w),500)'), after: cleanup },
  { id: 'tl-review-who', go: then(at("g=e.takeLast(e.timeUp(e.start(g,w),5000),3)"), click(/Змінити$/)), after: cleanup },
  { id: 'tl-menu', go: then(at('play()'), click('Меню гри')), after: cleanup },
  { id: 'tl-end', go: at(`${LATER};g={...g,scores:[31,28,19,22,30,12],phase:'end',order:[0],pos:0,turn:null}`), after: cleanup },
  { id: 'tl-end-two', go: at("play();play();g={...g,scores:[31,24],phase:'end',order:[0],pos:0,turn:null}", TWO), after: cleanup },
  { id: 'tl-end-early', go: at('play();play();g=e.finish(g)'), after: cleanup },
  { id: 'menu-unfinished', go: then(at('play()'), async (p) => p.evaluate(`window.__shpyhun.nav.resetTo({name:'menu'})`)), after: cleanup },
];

/** An online room from a still preview (src/games/tlumach/online/screens/preview.ts), built with the real rules. */
const online = (state, ...after) => async (p) => {
  await p.evaluate(`(async()=>{const m=await import('/src/games/tlumach/online/screens/preview.ts');m.showAliasOnline(${JSON.stringify(state)})})()`);
  await p.waitForTimeout(600);
  for (const f of after) await f(p);
};
const TEAMS = ['Восьминоги', 'Команда Олени', 'Їжаки', 'Вареники', 'Метелики', 'Пінгвіни'];
const LATE = { scores: [21, 28] };
const FULL = { players: 16, teams: TEAMS, scores: [21, 28, 19, 22, 30, 12] };

TLUMACH_STATES.push(
  { id: 'tl-on-lobby', go: online({ admin: true }) },
  { id: 'tl-on-lobby-few', go: online({ admin: true, players: 2 }) },
  { id: 'tl-on-lobby-many', go: online(FULL) },
  { id: 'tl-on-lobby-hat', go: online({ admin: true, players: 8, hat: true, teams: TEAMS.slice(0, 3) }) },
  { id: 'tl-on-mine', go: online({ admin: true }, click(/^Ти в команді/)) },
  { id: 'tl-on-teams', go: online({ admin: true, players: 12, teams: TEAMS }, click(/^Грають/)) },
  { id: 'tl-on-person', go: online({ admin: true, players: 8, teams: TEAMS.slice(0, 4) }, click(/^Марія/)) },
  { id: 'tl-on-ready-mine', go: online({ at: 'ready', mine: true }) },
  { id: 'tl-on-ready-mate', go: online({ at: 'ready', mate: true, ...LATE }) },
  { id: 'tl-on-ready', go: online({ at: 'ready', ...FULL }) },
  { id: 'tl-on-ready-away', go: online({ at: 'ready', admin: true, away: true, ...LATE }) },
  { id: 'tl-on-ready-short', go: online({ at: 'ready', admin: true, short: true }) },
  { id: 'tl-on-ready-hat', go: online({ at: 'ready', mine: true, hat: true, players: 8 }) },
  { id: 'tl-on-turn-mine', go: online({ at: 'turn', mine: true, admin: true, words: 3 }) },
  { id: 'tl-on-covered', go: online({ at: 'paused', mine: true }) },
  { id: 'tl-on-turn-mate', go: online({ at: 'turn', mate: true }) },
  { id: 'tl-on-turn', go: online({ at: 'turn', words: 16, ...FULL }) },
  { id: 'tl-on-turn-hat', go: online({ at: 'turn', hat: true, words: 5 }) },
  { id: 'tl-on-turn-away', go: online({ at: 'turn', away: true, admin: true }) },
  { id: 'tl-on-turn-paused', go: online({ at: 'paused', mate: true, words: 0 }) },
  { id: 'tl-on-turn-guest', go: online({ at: 'turn', guest: true }) },
  { id: 'tl-on-turn-line', go: online({ at: 'turn', line: 'host' }) },
  { id: 'tl-on-last-mine', go: online({ at: 'last', mine: true, admin: true, ...FULL }) },
  { id: 'tl-on-last', go: online({ at: 'last' }) },
  { id: 'tl-on-last-own', go: online({ at: 'last', own: true, mate: true }) },
  { id: 'tl-on-who', go: online({ at: 'who' }) },
  { id: 'tl-on-review', go: online({ at: 'review', words: 9 }) },
  { id: 'tl-on-review-mine', go: online({ at: 'review', mine: true, words: 9, ...FULL }) },
  { id: 'tl-on-menu', go: online({ at: 'turn', admin: true, ...FULL }, click(/^Меню гри/)) },
  { id: 'tl-on-end', go: online({ at: 'end' }) },
  { id: 'tl-on-end-admin', go: online({ at: 'end', admin: true, ...FULL }) },
);

// «tl-review» is a list of the words of a turn: it scrolls by nature, its button does not.
const MUST = [...TLUMACH_STATES.filter((s) => /^tl-on-(ready|turn-|covered|last|who|end)/.test(s.id)).map((s) => s.id), 'tl-home', 'tl-home-resume', 'tl-ready', 'tl-ready-two', 'tl-ready-split', 'tl-ready-split-later', 'tl-ready-later', 'tl-ready-extra', 'tl-count', 'tl-turn', 'tl-turn-long', 'tl-turn-phrase', 'tl-covered', 'tl-last', 'tl-last-two', 'tl-last-who', 'tl-last-own', 'tl-last-own-who', 'tl-review-own', 'tl-review-late', 'tl-review-empty', 'tl-end', 'tl-end-two', 'tl-end-early'];

export function addTlumach(states, mustFit) {
  states.push(...TLUMACH_STATES);
  for (const id of MUST) mustFit.add(id);
}
