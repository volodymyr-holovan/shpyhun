// States of «Just One» for scripts/layout-sweep.mjs, built with the app's own modules
// (window.__shpyhun.jstore / jgame, exposed by src/main.tsx in dev builds).

const FIVE = ['Оля', 'Тарас', 'Ліза', 'Максим', 'Соломія'];
const TWELVE = ['Оля', 'Тарас', 'Ліза', 'Максим', 'Олександра Вікторівна', 'Іван', 'Соломія', 'Юрко', 'Бабуся Ганна', 'Дмитро', 'Катя', 'Петро'];
const WORDS = ['Маяк', 'Пиріг', 'Холодильник', 'Тінь', 'Міст', 'Сантехнік', 'Єдиноріг', 'Поліцейський', 'Лабіринт', 'Кактус', 'Веселка', 'Цвях'];
const HINTS = ['світло', 'море', 'ліхтарник', 'море', 'самотність', 'скеля', 'кораблекатастрофа', 'башта', 'ніч', 'промінь', 'моря'];

/** Put a game on screen: `past` words are over, then `steps` (JS over g = the game, e = the rules, write(k) = k hints). */
const at = (steps = '', { players = FIVE, total = 13, past = 0, word = '', then = '' } = {}) => async (p) => {
  await p.waitForFunction(() => window.__shpyhun?.jstore, null, { timeout: 15000 });
  await p.evaluate(`(async()=>{const H=window.__shpyhun;const st=H.jstore,e=H.jgame,nav=H.nav;
    const words=${JSON.stringify(WORDS)},hints=${JSON.stringify(HINTS)},players=${JSON.stringify(players)};
    const pack=Array.from({length:${total}+4},(_,i)=>({text:${JSON.stringify(word)}||words[i%words.length],at:i}));
    let g={v:1,id:'t1',createdAt:Date.now(),players,...e.createRound({n:players.length,first:0,total:${total},pack})};
    const write=(k)=>{for(let i=0;i<k&&g.phase==='write';i++)g=e.write(g,e.writerNow(g),players.length===3?[hints[g.given.length],hints[g.given.length+4]]:[hints[g.given.length%hints.length]])};
    const play=(i)=>{write(99);g=e.toGuess(g);g=e.next(e.verdict(g,i%5===1?'wrong':i%5===3?'passed':'won'))};
    for(let i=0;g.phase!=='end'&&g.past.length<${past};i++)play(i);
    ${steps};
    nav.resetTo({name:'justone/home'});await new Promise((r)=>setTimeout(r,60));st.kit.begin(g);${then}nav.navigate({name:'justone/game'})})()`);
  await p.waitForTimeout(600);
};
const nav = (route, setup = '{}') => async (p) => {
  await p.waitForFunction(() => window.__shpyhun?.jstore, null, { timeout: 15000 });
  await p.evaluate(`(()=>{const H=window.__shpyhun;H.jstore.kit.end();H.jstore.kit.patchSetup({count:6,total:13,useNames:false,...${setup}});H.nav.resetTo({name:'justone/home'});${route ? `H.nav.navigate({name:'${route}'})` : ''}})()`);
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
/** An online room from a still preview (src/games/justone/online/screens/preview.ts), built with the real rules. */
const online = (state, ...after) => async (p) => {
  await p.evaluate(`(async()=>{const m=await import('/src/games/justone/online/screens/preview.ts');m.showJustoneOnline(${JSON.stringify(state)})})()`);
  await p.waitForTimeout(500);
  for (const f of after) await f(p);
};

export const JUSTONE_STATES = [
  { id: 'jo-home', go: nav('') },
  { id: 'jo-home-resume', go: then(at('', { past: 4 }), async (p) => p.evaluate("window.__shpyhun.nav.resetTo({name:'justone/home'})")) },
  { id: 'jo-rules', go: nav('justone/rules') },
  { id: 'jo-setup', go: nav('justone/setup') },
  { id: 'jo-setup-total', go: then(nav('justone/setup', '{total:13}'), click(/^Вгадуємо/)) },
  { id: 'jo-cover', go: at('write(1)', { past: 5 }) },
  { id: 'jo-cover-first', go: at('') },
  { id: 'jo-cover-many', go: at('write(3)', { players: TWELVE, total: 13, past: 9 }) },
  { id: 'jo-write', go: then(at(''), open) },
  { id: 'jo-write-on', go: then(at('write(2)', { past: 5, word: 'Холодильник', then: "st.kit.patchDraft(g,{text:['зима'],opened:true});" }), open) },
  { id: 'jo-write-three', go: then(at('', { players: FIVE.slice(0, 3), word: 'Поліцейський' }), open) },
  { id: 'jo-write-last', go: then(at('write(3)'), open) },
  { id: 'jo-menu', go: then(at('write(1)', { past: 3 }), open, click('Меню гри')) },
  { id: 'jo-menu-undo', go: then(at('', { past: 3 }), click('Меню гри')) },
  { id: 'jo-course', go: then(at('write(99);g=e.toGuess(g)', { past: 5 }), async (p) => p.locator('.band .course').click(), async (p) => p.waitForTimeout(400)) },
  { id: 'jo-course-many', go: then(at('write(99);g=e.toGuess(g)', { players: TWELVE, past: 9 }), async (p) => p.locator('.band .course').click(), async (p) => p.waitForTimeout(400)) },
  { id: 'jo-guess', go: at('write(99);g=e.toGuess(g)', { past: 5 }) },
  { id: 'jo-guess-many', go: at('write(99);g=e.toGuess(g)', { players: TWELVE }) },
  { id: 'jo-guess-nothing', go: at('write(99);for(let i=0;i<4;i++)if(!g.hints[i].out)g=e.toggle(g,i);g=e.toGuess(g)') },
  { id: 'jo-answer', go: at('write(99);g=e.openWord(e.toGuess(g))', { past: 5 }) },
  { id: 'jo-answer-many', go: at('write(99);g=e.openWord(e.toGuess(g))', { players: TWELVE, word: 'Поліцейський' }) },
  { id: 'jo-answer-passed', go: at("write(99);g=e.verdict(e.toGuess(g),'passed')") },
  { id: 'jo-end', go: at('', { past: 13 }) },
  { id: 'jo-end-long', go: at('', { players: TWELVE, total: 13, past: 13 }) },
  { id: 'jo-end-people', go: then(at('', { past: 13 }), async (p) => p.waitForTimeout(900), click('Хто грає')) },
  { id: 'jo-on-lobby', go: online({ admin: true }) },
  { id: 'jo-on-lobby-many', go: online({ players: 12 }) },
  { id: 'jo-on-cover', go: online({ at: 'write', past: 4 }) },
  { id: 'jo-on-write', go: online({ at: 'write', past: 4 }, open) },
  { id: 'jo-on-wait', go: online({ at: 'write', given: 2, past: 4 }) },
  { id: 'jo-on-wait-most', go: online({ at: 'write', given: 8, players: 12, admin: true, total: 13 }) },
  { id: 'jo-on-guesser', go: online({ at: 'write', as: 'guesser', given: 1 }) },
  { id: 'jo-on-guesser-check', go: online({ at: 'check', as: 'guesser' }) },
  { id: 'jo-on-guest', go: online({ at: 'write', as: 'guest', given: 1 }) },
  { id: 'jo-on-menu', go: online({ at: 'write', given: 3, admin: true, past: 2 }, click(/^Меню гри/)) },
  { id: 'jo-on-check', go: online({ at: 'check', admin: true }) },
  { id: 'jo-on-check-many', go: online({ at: 'check', players: 12, word: 'Поліцейський' }) },
  { id: 'jo-on-guess', go: online({ at: 'guess', as: 'guesser', players: 12 }) },
  { id: 'jo-on-guess-writer', go: online({ at: 'guess', past: 3 }) },
  { id: 'jo-on-guess-lost', go: online({ at: 'guess', as: 'guesser', line: 'lost' }) },
  { id: 'jo-on-answer', go: online({ at: 'answer', admin: true }) },
  { id: 'jo-on-answer-guest', go: online({ at: 'answer', as: 'guest', players: 12 }) },
  { id: 'jo-on-end', go: online({ at: 'end', admin: true }) },
  { id: 'jo-on-end-guest', go: online({ at: 'end', total: 13 }) },
];
const MUST = JUSTONE_STATES.map((s) => s.id).filter((id) => /home|setup$|cover|write|check|guess|answer|end$|wait|guest/.test(id) && !/menu|many|lobby|long/.test(id));

export function addJustone(states, mustFit) {
  states.push(...JUSTONE_STATES);
  for (const id of MUST) mustFit.add(id);
}
