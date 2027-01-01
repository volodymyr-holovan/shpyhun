// «Мафія» states for scripts/layout-sweep.mjs (and anything else that drives the dev server).
// Every state is built with the app's own module instances, so it is a real game with real rules.

/** A table of nine with fixed roles, moved to a phase by `steps` (JS over g; e = engine, c = story, now). */
const at = (steps = '', { host = 'host', count = 9, names = false, firstNight = false } = {}) => async (p) => {
  await p.evaluate(`(async()=>{const H=window.__shpyhun,s=H.mstore,e=H.mengine,c=await import('/src/games/mafia/logic/story.ts'),now=Date.now();
    s.endGame();s.patchSetup({useNames:false,count:${count},mafia:0,roles:['doctor','commissar','don','courtesan','kamikaze'],host:'${host}',voiceHost:false,rules:{firstNightKill:${firstNight}},timer:-1});
    let g=s.startGame()??s.game.value;
    const roles=['civilian','don','mafia','doctor','commissar','courtesan','kamikaze','civilian','civilian'];
    const long=['Оля','Тарас','Олександра-Вікторія','Іван','Марічка','Дмитро','Юля','Богдан','Софія'];
    if(${count}===9)g={...g,players:g.players.map((x,i)=>({...x,role:roles[i],name:${names}?long[i]:x.name})),seats:!${names}};
    const begin=()=>{g=c.begin({...g,phase:'handoff',opens:g.players.map(()=>1)},now)};
    const vote=()=>{g=c.openVote(g,now)};
    const out=(...ids)=>{g={...g,players:g.players.map((x,i)=>ids.includes(i)?{...x,alive:false,out:{at:1,day:false,cause:'mafia'}}:x)}};
    ${steps};s.setGame(g);H.nav.resetTo({name:'mafia/home'});H.nav.navigate({name:'mafia/game'})})()`);
  await p.waitForTimeout(350);
};
const route = (name, before = '') => async (p) => {
  await p.evaluate(`(async()=>{const H=window.__shpyhun,s=H.mstore;s.endGame();${before};H.nav.resetTo({name:'mafia/home'});${name === 'mafia/home' ? '' : `H.nav.navigate({name:'${name}'})`}})()`);
  await p.waitForTimeout(350);
};
/** An online room from a still preview (src/games/mafia/online/screens/preview.ts), built with the real rules. */
const mo = (state) => async (p) => {
  await p.evaluate(`(async()=>{const m=await import('/src/games/mafia/online/screens/preview.ts');m.showMafiaOnline(${JSON.stringify(state)})})()`);
  await p.waitForTimeout(350);
};
/** A button that has just come up sleeps for 900 ms (core/ui/deal.tsx); the click waits for it. */
const tap = (name) => async (p) => {
  await p.getByRole('button', { name }).first().click({ timeout: 5000 });
  await p.waitForTimeout(400);
};
const pad = async (p) => {
  await p.locator('.reveal-pad').last().click({ timeout: 5000 });
  await p.waitForTimeout(700); // past the guard that keeps the opening tap from picking
};
const pick = (text) => async (p) => {
  await p.locator('.pick', { hasText: text }).first().click({ timeout: 5000 });
  await p.waitForTimeout(250);
};
const then = (...fns) => async (p) => {
  for (const f of fns) await f(p);
};
const drop = async (p) => p.evaluate(() => window.__shpyhun.mstore.endGame());

const OFFLINE = [
  ['mafia-home', route('mafia/home')],
  ['mafia-home-resume', route('mafia/home', 's.startGame()'), drop],
  ['mafia-setup', route('mafia/setup')],
  ['mafia-setup-roles', then(route('mafia/setup'), tap('У грі'))],
  ['mafia-setup-host', then(route('mafia/setup'), tap('Гру веде'))],
  ['mafia-setup-rules', then(route('mafia/setup'), tap(/^Правила|^Особливі/))],
  ['mafia-rules', route('mafia/rules')],
  ['mafia-roles', route('mafia/roles')],
  ['mafia-deal', at()],
  ['mafia-card', then(at(), pad)],
  ['mafia-card-family', then(at('g={...g,dealIdx:1}'), pad)],
  ['mafia-handoff', at("g={...g,phase:'handoff',opens:[1,3,1,2,1,1,1,1,1]}")],
  ['mafia-day', at('begin()', { names: true })],
  ['mafia-course', then(at('begin();vote()', { names: true }), async (p) => p.locator('.band .course').click(), async (p) => p.waitForTimeout(400))],
  ['mafia-menu', then(at('begin()'), tap('Меню гри'))],
  ['mafia-left', then(at('begin()', { names: true }), tap('Меню гри'), tap('Хтось пішов'))],
  ['mafia-myrole', then(at('begin()'), tap('Меню гри'), tap('Моя роль'))],
  ['mafia-vote', at('begin();vote()', { names: true })],
  ['mafia-vote-24', at('begin();vote()', { count: 24 })],
  ['mafia-hands', then(at('begin();vote()', { names: true }), tap('Порахувати руки'))],
  // From the home page: the count of hands of the state before would stay open.
  ['mafia-hands-alibi', then(route('mafia/home'), at('begin();vote();g={...g,alibi:3}', { names: true }), tap('Порахувати руки'), async (p) => p.locator('.mg-hands li').nth(3).getByRole('button').nth(1).click())],
  ['mafia-defence', at('begin();vote();g=c.countHands({...g,vote:{...g.vote,counts:{2:4,4:4}}})', { names: true })],
  ['mafia-verdict', at('begin();vote();g=c.verdict(g,4)', { names: true })],
  ['mafia-kamikaze', at('begin();vote();g=c.verdict(g,6)', { names: true })],
  ['mafia-night-cover', at('begin();g=e.startNight(g)', { names: true })],
  ['mafia-night', then(at('begin();g={...e.startNight(g),step:1}', { names: true }), tap('Показати'))],
  ['mafia-night-table', then(at('begin();g={...e.startNight(g),step:1}'), tap('Показати'), tap('Стіл'), async (p) => p.getByRole('alertdialog').getByRole('button').first().click())],
  ['mafia-phone-ready', at('begin();g=e.startNight(g)', { host: 'phone' })],
  ['mafia-phone-dark', then(at('begin();g=e.startNight(g)', { host: 'phone' }), tap('Почати ніч'))],
  ['mafia-morning', at("begin();g=e.startNight(g);out(0,3);g={...g,phase:'morning',report:'dawn',dead:[0,3]}", { names: true })],
  ['mafia-morning-one', at("begin();g=e.startNight(g);out(2);g={...g,phase:'morning',report:'dawn',dead:[2]}", { names: true })],
  ['mafia-end', at("begin();out(0,1,2);g={...g,phase:'end',winner:'town'}", { names: true })],
  ['mafia-end-mafia', at("begin();out(0,3,4,5,6);g={...g,phase:'end',winner:'mafia'}", { names: true })],
  ['mafia-end-24', at("begin();g={...g,phase:'end',winner:'town'}", { count: 24 })],
];
const ONLINE = [
  ['mo-entry', mo({ net: 'idle' })],
  ['mo-asking', mo({ net: 'searching', asking: true })],
  ['mo-lobby', mo({ phase: 'lobby', admin: true })],
  ['mo-lobby-16', mo({ phase: 'lobby', players: 16 })],
  ['mo-lobby-night', then(mo({ phase: 'lobby', admin: true }), tap(/^Ніч триває/))],
  ['mo-deal', mo({ phase: 'deal', mafia: true })],
  ['mo-card', then(mo({ phase: 'deal', mafia: true, players: 12 }), pad)],
  ['mo-wait', mo({ phase: 'wait', admin: true })],
  ['mo-night', mo({ phase: 'night' })],
  ['mo-night-open', then(mo({ phase: 'night' }), pad)],
  ['mo-night-16', then(mo({ phase: 'night', players: 16 }), pad)],
  ['mo-night-family', then(mo({ phase: 'night', mafia: true, players: 12 }), pad)],
  ['mo-night-refused', then(mo({ phase: 'night', players: 16, seat: 1 }), pad, pick('Тарас'))],
  ['mo-night-done', then(mo({ phase: 'night', form: 'done', mafia: true, players: 16 }), pad)],
  ['mo-night-locked', then(mo({ phase: 'night', form: 'locked', players: 16 }), pad)],
  ['mo-night-paused', then(mo({ phase: 'night', form: 'paused', admin: true }), pad)],
  ['mo-night-cupid', then(mo({ phase: 'night', cupid: true, role: 'cupid' }), pad)],
  ['mo-night-out', mo({ phase: 'night', dead: true })],
  ['mo-result', mo({ phase: 'result', role: 'commissar', players: 12 })],
  ['mo-result-open', then(mo({ phase: 'result', role: 'commissar', players: 12 }), pad)],
  ['mo-result-don', mo({ phase: 'result', role: 'don', players: 16 })],
  ['mo-notes', then(mo({ phase: 'result', role: 'journalist', players: 16 }), tap('Моя роль'), pad)],
  ['mo-news', mo({ phase: 'news' })],
  ['mo-day', mo({ phase: 'day', admin: true, players: 16 })],
  ['mo-day-long', mo({ phase: 'day', admin: true, players: 8, left: 725 })],
  ['mo-vote', mo({ phase: 'vote', admin: true, players: 16 })],
  ['mo-defence', mo({ phase: 'defence', admin: true })],
  ['mo-kamikaze', mo({ phase: 'kamikaze', role: 'kamikaze', players: 16 })],
  ['mo-verdict', mo({ phase: 'verdict', players: 12 })],
  ['mo-last', mo({ phase: 'last', admin: true })],
  ['mo-end', mo({ phase: 'end', admin: true, players: 12 })],
  ['mo-end-mafia', mo({ phase: 'end', admin: true, players: 12, won: 'mafia' })],
  ['mo-lock', mo({ phase: 'day', admin: true, locked: true })],
  ['mo-spectator', mo({ phase: 'spectator' })],
  ['mo-role', then(mo({ phase: 'day', mafia: true, players: 10 }), tap('Моя роль'), pad)],
  ['mo-line', mo({ phase: 'day', line: 'host' })],
  ['mo-admin', then(mo({ phase: 'day', admin: true }), async (p) => { await p.locator('.conn').click({ timeout: 5000 }); await p.waitForTimeout(400); })],
];
/** Their page may scroll: setup, rules and lists with sheets of their own. Every other one must fit. */
const MAY_SCROLL = /^(mafia-setup|mafia-rules|mafia-roles|mo-entry|mo-asking|mo-lobby)/;

export function addMafia(STATES, MUST_FIT) {
  for (const [id, go, after] of [...OFFLINE, ...ONLINE]) {
    STATES.push({ id, go, after });
    if (!MAY_SCROLL.test(id)) MUST_FIT.add(id);
  }
}
