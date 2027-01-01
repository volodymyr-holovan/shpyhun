// States of «Брехалище» for scripts/layout-sweep.mjs, built with the app's own modules
// (window.__shpyhun.fstore / fgame, exposed by src/main.tsx in dev builds).

const FIVE = ['Оля', 'Тарас', 'Ліза', 'Максим', 'Соломія'];
const TEN = ['Оля', 'Тарас', 'Ліза', 'Максим', 'Олександра Вікторівна', 'Іван', 'Соломія', 'Юрко', 'Бабуся Ганна', 'Дмитро'];
const PACK = [
  ['animals', 'Замолоду одна медуза вміє ставати ___', 'поліпом', ['сухою', 'двома медузами', 'невидимою', 'отруйною']],
  ['food', '1965 року астронавт Джон Янг потайки проніс на космічний корабель ___', 'сендвіч із солониною', ['пляшку бурбону', 'живу мишу', 'банку огірків', 'губну гармошку']],
  ['medicine', 'Коли людина засинає й раптом чує неіснуючий вибух, лікарі кажуть про синдром ___', 'голови, що вибухає', ['внутрішнього феєрверка', 'нічної гармати', 'грому в подушці', 'тріснутого сну']],
  ['fashion', 'Гумові рукавички прийшли в операційну, бо хірург Вільям Голстед, який оперував у Балтиморі щодня, хотів ___', 'вберегти руки коханої', ['сховати обручку від пацієнток', 'не мити рук між операціями', 'грітися взимку в лікарні', 'приховати тремтіння рук']],
].map(([cat, text, answer, lies], at) => ({ cat, at, of: 90, text, answer, also: [], lies }));
const MADE = [
  'сухою, як осінній листок на морозі',
  'котом',
  'капелюх свого дядька',
  'три кілограми сушених грибів і компот',
  'дерев’яну ложку',
  'нічого',
  'запрошення на власне весілля',
  'мокрий рушник',
  'парасольку для собаки',
  'чужий паспорт',
];

/** Put a game on screen: `past` words are over, then `steps` (JS over g = the game, e = the rules). */
const at = (steps = '', { players = FIVE, total = 5, fact = 'g.no', past = 0, then = '' } = {}) => async (p) => {
  await p.waitForFunction(() => window.__shpyhun?.fstore, null, { timeout: 15000 });
  await p.evaluate(`(async()=>{const H=window.__shpyhun;const st=H.fstore,e=H.fgame,nav=H.nav;
    const made=${JSON.stringify(MADE)},players=${JSON.stringify(players)};
    let g={v:1,id:'t1',createdAt:Date.now(),players,...e.createRound({n:players.length,first:0,total:${total},mix:5})},pack=${JSON.stringify(PACK)};
    const pick=(i=g.no)=>{g=e.pick(g,pack[i%pack.length])};
    const write=(k=99)=>{g=e.toWrite(g);for(let i=0;i<k&&g.phase==='write';i++){const s=e.writerNow(g);g=e.write(g,s,made[(s+g.no)%made.length])}};
    const vote=(k=99)=>{g=e.toVote(g);for(let i=0;i<k&&e.voterNow(g)>=0;i++){const s=e.voterNow(g);g=e.vote(g,s,g.lines.findIndex((l,x)=>!l.by.includes(s)&&x>=s%3))}};
    const open=(want)=>{g=e.toOpen(g);for(let i=0;i<40&&g.phase==='open';i++){const o=e.openingNow(g);if((o.at==='line'?(o.told?'told':'line'):o.at)===want)return;g=e.reveal(g)}};
    for(let i=0;i<${past};i++){pick();write();vote();open('');if(g.phase==='score')g=e.next(g)}
    const F=${fact};${steps};
    nav.resetTo({name:'fibs/home'});await new Promise((r)=>setTimeout(r,60));st.kit.begin(g);${then}nav.navigate({name:'fibs/game'})})()`);
  await p.waitForTimeout(600);
};
const nav = (route, setup = '{}') => async (p) => {
  await p.waitForFunction(() => window.__shpyhun?.fstore, null, { timeout: 15000 });
  await p.evaluate(`(()=>{const H=window.__shpyhun;H.fstore.kit.end();H.fstore.kit.patchSetup({count:6,total:3,useNames:false,...${setup}});H.nav.resetTo({name:'fibs/home'});${route ? `H.nav.navigate({name:'${route}'})` : ''}})()`);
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
/** An online room from a still preview (src/games/fibs/online/screens/preview.ts), built with the real rules. */
const online = (state, ...after) => async (p) => {
  await p.evaluate(`(async()=>{const m=await import('/src/games/fibs/online/screens/preview.ts');m.showFibsOnline(${JSON.stringify({ pack: PACK, made: MADE, ...state })})})()`);
  await p.waitForTimeout(500);
  for (const f of after) await f(p);
};

export const FIBS_STATES = [
  { id: 'fi-home', go: nav('') },
  { id: 'fi-home-resume', go: then(at('', { past: 1 }), async (p) => p.evaluate("window.__shpyhun.nav.resetTo({name:'fibs/home'})")) },
  { id: 'fi-rules', go: nav('fibs/rules') },
  { id: 'fi-setup', go: nav('fibs/setup') },
  { id: 'fi-setup-total', go: then(nav('fibs/setup', '{total:8}'), click(/^Граємо/)) },
  { id: 'fi-pick', go: at('') },
  { id: 'fi-pick-other', go: then(at('', { players: TEN, past: 4 }), async (p) => p.waitForTimeout(900), click('Інші категорії')) },
  { id: 'fi-fact', go: at('pick(0)') },
  { id: 'fi-fact-long', go: at('pick(3)', { past: 1 }) },
  { id: 'fi-cover', go: at('pick(1);write(2)') },
  { id: 'fi-cover-many', go: at('pick(1);write(6)', { players: TEN, past: 1 }) },
  { id: 'fi-write', go: then(at('pick(1);write(0)'), open) },
  { id: 'fi-write-long', go: then(at('pick(3);write(4)', { past: 1, then: "st.kit.patchDraft(g,{text:['врятувати бабусину порцелянову чашку'],opened:true});" }), open) },
  { id: 'fi-write-close', go: then(at('pick(1);write(1)', { then: "st.kit.patchDraft(g,{text:['сендвич з солониною'],opened:true});" }), open, async (p) => p.waitForTimeout(700), async (p) => p.locator('.pass').click(), async (p) => p.waitForTimeout(300)) },
  { id: 'fi-menu', go: then(at('pick(1);write(2)', { past: 1 }), click('Меню гри')) },
  { id: 'fi-menu-swap', go: then(at('pick(1);write(2)', { past: 1 }), click('Меню гри'), click('Інший факт')) },
  { id: 'fi-read', go: at('pick(1);write()') },
  { id: 'fi-read-three', go: at('pick(2);write()', { players: FIVE.slice(0, 3) }) },
  { id: 'fi-read-many', go: at('pick(3);write()', { players: TEN }) },
  { id: 'fi-vote', go: at('pick(1);write();vote(2)') },
  { id: 'fi-vote-many', go: at('pick(3);write();vote(7)', { players: TEN }) },
  { id: 'fi-vote-all', go: at('pick(1);write();vote()') },
  { id: 'fi-open', go: at("pick(1);write();vote();open('line')") },
  { id: 'fi-open-told', go: at("pick(1);write();vote();open('told')") },
  { id: 'fi-open-real', go: at("pick(1);write();vote();open('real')", { past: 1 }) },
  { id: 'fi-open-real-long', go: at("pick(3);write();vote();open('real')") },
  { id: 'fi-open-rest', go: at("pick(1);write();vote();open('rest')", { players: FIVE.slice(0, 3) }) },
  { id: 'fi-score', go: at("pick(1);write();vote();open('')", { past: 1 }) },
  { id: 'fi-score-many', go: at("pick(1);write();vote();open('')", { players: TEN, past: 5 }) },
  { id: 'fi-course', go: then(at("pick(1);write();vote();open('')", { players: TEN, past: 3 }), async (p) => p.locator('.band .course').click(), async (p) => p.waitForTimeout(400)) },
  { id: 'fi-end', go: at('', { past: 5 }) },
  { id: 'fi-end-many', go: at('', { players: TEN, past: 10 }) },
  { id: 'fi-on-lobby', go: online({ admin: true }) },
  { id: 'fi-on-lobby-many', go: online({ players: 10 }) },
  { id: 'fi-on-pick', go: online({ at: 'pick', past: 0 }) },
  { id: 'fi-on-pick-wait', go: online({ at: 'pick', past: 2 }) },
  { id: 'fi-on-pick-admin', go: online({ at: 'pick', past: 2, admin: true }) },
  { id: 'fi-on-cover', go: online({ at: 'write', fact: 1 }) },
  { id: 'fi-on-cover-long', go: online({ at: 'write', fact: 3 }) },
  { id: 'fi-on-write', go: online({ at: 'write', past: 1, fact: 1 }, open) },
  { id: 'fi-on-wait', go: online({ at: 'write', given: 2, fact: 1 }) },
  { id: 'fi-on-wait-most', go: online({ at: 'write', given: 6, players: 10, admin: true, past: 1, fact: 3 }) },
  { id: 'fi-on-guest', go: online({ at: 'write', guest: true, given: 1, fact: 1 }) },
  { id: 'fi-on-menu', go: online({ at: 'write', given: 3, admin: true, past: 1 }, click(/^Меню гри/)) },
  { id: 'fi-on-vote', go: online({ at: 'vote', fact: 1 }) },
  { id: 'fi-on-vote-pick', go: online({ at: 'vote', players: 10, fact: 3 }, async (p) => p.locator('button.bl-line:enabled').nth(3).click(), async (p) => p.waitForTimeout(300)) },
  { id: 'fi-on-vote-done', go: online({ at: 'vote', given: 2, fact: 1 }) },
  { id: 'fi-on-open', go: online({ at: 'open', admin: true, fact: 1 }) },
  { id: 'fi-on-open-real', go: online({ at: 'open', opening: 'real', fact: 1 }) },
  { id: 'fi-on-score', go: online({ at: 'score', past: 1, admin: true }) },
  { id: 'fi-on-lost', go: online({ at: 'vote', given: 2, line: 'lost' }) },
  { id: 'fi-on-end', go: online({ at: 'end', admin: true }) },
  { id: 'fi-on-end-guest', go: online({ at: 'end', players: 10 }) },
];
const MUST = FIBS_STATES.map((s) => s.id).filter((id) => /home|setup$|pick|fact|cover|write|open|score|end$|wait|guest$/.test(id) && !/menu|many|lobby|vote|rest/.test(id));

export function addFibs(states, mustFit) {
  states.push(...FIBS_STATES);
  for (const id of MUST) mustFit.add(id);
}
