// States of «Codenames» for scripts/layout-sweep.mjs, built with the app's own modules
// (window.__shpyhun.cstore / cgame, exposed by src/main.tsx in dev builds).

// The three longest lie in the wide places (0, 12, 24); the others are as wide as words of seven letters get.
const WORDS = ['Перехрестя', 'Коса', 'Замок', 'Ключ', 'Гвіздок', 'Мушля', 'Щит', 'Маяк', 'Журавель'.slice(0, 7), 'Лев', 'Шоломи', 'Крісло', 'Велосипед', 'Шафа', 'Кран', 'Місяць', 'Ковш', 'Комета', 'Фокус', 'Лицар', 'Дошка', 'Ромашка', 'Рак', 'Тінь', 'Барабанник'];
const KEY = [0, 1, 2, 0, 1, 0, 2, 0, 1, 1, 2, 0, 1, 0, 3, 1, 0, 2, 0, 1, 2, 1, 0, 2, 2];
const CARDS = WORDS.map((text, i) => ({ text, at: i, owner: KEY[i], open: false }));

/** Put a game on screen after `steps` (JS over g = the game, e = the rules, find(owner) = a closed word of theirs). */
const at = (steps = '', { time = 0 } = {}) => async (p) => {
  await p.waitForFunction(() => window.__shpyhun?.cstore, null, { timeout: 15000 });
  await p.evaluate(`(async()=>{const H=window.__shpyhun;const st=H.cstore,e=H.cgame,nav=H.nav;
    let g={v:1,id:'t1',createdAt:Date.now()-60000,time:${time},since:Date.now()-13000,...e.createRound({first:0,cards:${JSON.stringify(CARDS)}})};
    const find=(o)=>g.cards.findIndex((c)=>c.owner===o&&!c.open);
    const say=(n=2)=>{g=e.clue(g,n)};const opens=(o)=>{g=e.open(g,find(o))};const pass=()=>{g=e.passOn(g)};
    const play=(n)=>{for(let i=0;i<n&&g.phase!=='end';i++){say();opens(g.turn);if(g.phase==='board')i%3===1?0:opens(2);if(g.phase!=='end')pass()}};
    ${steps};
    nav.resetTo({name:'codenames/home'});await new Promise((r)=>setTimeout(r,60));st.kit.begin(g);nav.navigate({name:'codenames/game'})})()`);
  await p.waitForTimeout(600);
};
const nav = (route) => async (p) => {
  await p.waitForFunction(() => window.__shpyhun?.cstore, null, { timeout: 15000 });
  await p.evaluate(`(()=>{const H=window.__shpyhun;H.cstore.kit.end();H.cstore.kit.patchSetup({first:-1,time:0});H.nav.resetTo({name:'codenames/home'});${route ? `H.nav.navigate({name:'${route}'})` : ''}})()`);
  await p.waitForTimeout(350);
};
const click = (name) => async (p) => {
  await p.getByRole('button', { name }).first().click({ timeout: 3000 });
  await p.waitForTimeout(400);
};
const then = (...fns) => async (p) => {
  for (const f of fns) await f(p);
};
const open = async (p) => {
  await p.waitForTimeout(700);
  await p.locator('.reveal-pad').first().click();
  await p.waitForTimeout(700);
};
/** An online room from a still preview (src/games/codenames/online/screens/preview.ts), built with the real rules. */
const online = (state, ...after) => async (p) => {
  await p.evaluate(`(async()=>{const m=await import('/src/games/codenames/online/screens/preview.ts');m.showCodenamesOnline(${JSON.stringify({ cards: CARDS, ...state })})})()`);
  await p.waitForTimeout(500);
  for (const f of after) await f(p);
};

export const CODENAMES_STATES = [
  { id: 'cn-home', go: nav('') },
  { id: 'cn-home-resume', go: then(at('play(3)'), async (p) => p.evaluate("window.__shpyhun.nav.resetTo({name:'codenames/home'})")) },
  { id: 'cn-rules', go: nav('codenames/rules') },
  { id: 'cn-setup', go: nav('codenames/setup') },
  { id: 'cn-setup-first', go: then(nav('codenames/setup'), click(/^Починають/)) },
  { id: 'cn-setup-time', go: then(nav('codenames/setup'), click(/^На хід/)) },
  { id: 'cn-cover', go: at('') },
  { id: 'cn-cover-red', go: at('play(5)', { time: 120 }) },
  { id: 'cn-key', go: then(at(''), open) },
  { id: 'cn-key-late', go: then(at('play(7)', { time: 120 }), open) },
  { id: 'cn-board', go: at('say(3)') },
  { id: 'cn-course', go: then(at('play(5);say(2)'), async (p) => p.locator('.band .course').click(), async (p) => p.waitForTimeout(400)) },
  { id: 'cn-board-point', go: then(at('play(2);say(2)', { time: 60 }), async (p) => p.locator('.cn-place--wide button').first().click(), async (p) => p.waitForTimeout(300)) },
  { id: 'cn-board-on', go: at('play(5);say(2);opens(g.turn)', { time: 180 }) },
  { id: 'cn-board-zero', go: at('say(0)') },
  { id: 'cn-done', go: at('play(2);say(2);opens(2)') },
  { id: 'cn-done-theirs', go: at('play(3);say(2);opens(g.turn===0?1:0)') },
  { id: 'cn-menu', go: then(at('say(2)'), click('Меню гри')) },
  { id: 'cn-menu-fresh', go: then(at('say(2)'), click('Меню гри'), click('Нові слова')) },
  { id: 'cn-peek', go: then(at('play(2);say(2)'), click('Меню гри'), click('Показати ключ ще раз'), open) },
  { id: 'cn-board-looked', go: at('play(5);say(2);opens(g.turn);g={...g,looks:12}', { time: 180 }) },
  { id: 'cn-end', go: at('play(40)') },
  { id: 'cn-end-black', go: at('play(3);say(2);opens(3)') },
  { id: 'cn-on-lobby', go: online({ admin: true }) },
  { id: 'cn-on-lobby-many', go: online({ players: 16, time: 120 }) },
  { id: 'cn-on-lobby-me', go: online({}, click(/ти/)) },
  { id: 'cn-on-lobby-few', go: online({ admin: true, players: 2 }) },
  { id: 'cn-on-cover', go: online({ at: 'key', as: 'captain' }) },
  { id: 'cn-on-key', go: online({ at: 'key', as: 'captain', time: 120 }, open) },
  { id: 'cn-on-clue', go: online({ at: 'key', as: 'captain', past: 2 }, open, click('Дати підказку')) },
  { id: 'cn-on-key-wait', go: online({ at: 'board', as: 'captain', past: 4, pointing: 3, players: 10 }, open) },
  { id: 'cn-on-thinks', go: online({ at: 'key', past: 3 }) },
  { id: 'cn-on-board', go: online({ at: 'board', past: 2, pointing: 5, players: 16, point: 6 }) },
  { id: 'cn-on-board-long', go: online({ at: 'board', past: 4, point: 12, time: 60 }) },
  { id: 'cn-on-board-other', go: online({ at: 'board', side: 1, past: 2, opened: 1 }) },
  { id: 'cn-on-clues', go: online({ at: 'board', past: 6 }, click('Усі підказки')) },
  { id: 'cn-on-menu', go: online({ at: 'board', past: 2, admin: true }, click(/^Меню гри/)) },
  { id: 'cn-on-lost', go: online({ at: 'board', past: 2, line: 'lost' }) },
  { id: 'cn-on-end', go: online({ at: 'end', admin: true }) },
  { id: 'cn-on-end-black', go: online({ at: 'end', black: true }) },
];
const MUST = CODENAMES_STATES.map((s) => s.id).filter((id) => /home|setup$|cover|key|board|done|peek|end|thinks|lost/.test(id));

export function addCodenames(states, mustFit) {
  states.push(...CODENAMES_STATES);
  for (const id of MUST) mustFit.add(id);
}
