// States of «17%» for scripts/layout-sweep.mjs, built with the app's own modules
// (window.__shpyhun.wstore / wgame, exposed by src/main.tsx in dev builds).

const FIVE = ['Оля', 'Тарас', 'Ліза', 'Максим', 'Соломія'];
const TEN = ['Оля', 'Тарас', 'Ліза', 'Максим', 'Олександра Вікторівна', 'Іван', 'Соломія', 'Юрко', 'Бабуся Ганна', 'Дмитро'];
const PACK = [
  ['Кобеняк', 'Довгий суконний плащ із капюшоном'],
  ['Веретільниця', 'Ящірка без ніг, яку плутають зі змією'],
  ['Гони', 'Стара міра довжини: скільки плуг пройде без повороту'],
  ['Плай', 'Стежка в горах'],
  ['Передновок', 'Час, коли старий хліб уже з’їли, а новий ще не вродив'],
  ['Шворінь', 'Товстий залізний стрижень, на якому повертається перед воза'],
  ['Куга', 'Болотна рослина без листя, з якої плетуть кошики'],
  ['Спиж', 'Сплав міді з оловом'],
  ['Каламар', 'Чорнильниця, яку носили при собі писарі'],
  ['Бовкун', 'Віл, якого запрягають самого, без пари'],
  ['Черінь', 'Дно печі, на якому печуть хліб'],
  ['Лелітка', 'Блискуча кругленька прикраса, яку пришивають до одягу'],
  ['Дерть', 'Грубо змелене зерно для худоби'],
  ['Ятір', 'Сітка на обручах, у яку запливає риба'],
  ['Кагла', 'Отвір, яким дим іде з печі в димар'],
  ['Отава', 'Трава, що виросла після косовиці'],
  ['Рінь', 'Дрібні камінці на березі річки'],
  ['Саж', 'Маленький хлів, у якому відгодовують свиню'],
].map(([text, means], at) => ({ text, means, at }));
const MADE = [
  'Людина, яка завжди запізнюється на ярмарок і скуповує те, що ніхто інший не захотів узяти',
  'Старий гриб',
  'Дерев’яна ложка для варення',
  'Козацький танець навприсядки',
  'Коротка палиця, якою підпирають двері клуні, щоб вітер не зачинив',
  'Риба, що живе в мулі',
  'Свято перед першим снігом',
  'Мішок без дна',
  'Прокислий борщ, який уже шкода викинути',
  'Дядько по матері',
];

/** Put a game on screen: `past` words are over, then `steps` (JS over g = the game, e = the rules). */
const at = (steps = '', { players = FIVE, total = 3, past = 0, then = '' } = {}) => async (p) => {
  await p.waitForFunction(() => window.__shpyhun?.wstore, null, { timeout: 15000 });
  await p.evaluate(`(async()=>{const H=window.__shpyhun;const st=H.wstore,e=H.wgame,nav=H.nav;
    const made=${JSON.stringify(MADE)},players=${JSON.stringify(players)};
    let g={v:1,id:'t1',createdAt:Date.now(),players,...e.createRound({n:players.length,first:0,total:${total},mix:5,pack:${JSON.stringify(PACK)}.slice(0,${total}+10)})};
    const write=(k=99)=>{g=e.toWrite(g);for(let i=0;i<k&&g.phase==='write';i++){const s=e.writerNow(g);g=e.write(g,s,made[(s+g.at)%made.length])}};
    const vote=(k=99)=>{g=e.toVote(g);for(let i=0;i<k&&e.voterNow(g)>=0;i++){const s=e.voterNow(g);g=e.vote(g,s,g.lines.findIndex((l,x)=>!l.by.includes(s)&&x>=s%3))}};
    const open=(want)=>{g=e.toOpen(g);for(let i=0;i<40&&g.phase==='open';i++){const o=e.openingNow(g);if((o.at==='line'?(o.told?'told':'line'):o.at)===want)return;g=e.reveal(g)}};
    for(let i=0;i<${past};i++){write();vote();open('');if(g.phase==='score')g=e.next(g)}
    ${steps};
    nav.resetTo({name:'balderdash/home'});await new Promise((r)=>setTimeout(r,60));st.kit.begin(g);${then}nav.navigate({name:'balderdash/game'})})()`);
  await p.waitForTimeout(600);
};
const nav = (route, setup = '{}') => async (p) => {
  await p.waitForFunction(() => window.__shpyhun?.wstore, null, { timeout: 15000 });
  await p.evaluate(`(()=>{const H=window.__shpyhun;H.wstore.kit.end();H.wstore.kit.patchSetup({count:6,total:3,useNames:false,...${setup}});H.nav.resetTo({name:'balderdash/home'});${route ? `H.nav.navigate({name:'${route}'})` : ''}})()`);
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
/** An online room from a still preview (src/games/balderdash/online/screens/preview.ts), built with the real rules. */
const online = (state, ...after) => async (p) => {
  await p.evaluate(`(async()=>{const m=await import('/src/games/balderdash/online/screens/preview.ts');m.showBalderdashOnline(${JSON.stringify({ pack: PACK, made: MADE, ...state })})})()`);
  await p.waitForTimeout(500);
  for (const f of after) await f(p);
};

export const BALDERDASH_STATES = [
  { id: 'ba-home', go: nav('') },
  { id: 'ba-home-resume', go: then(at('', { past: 1 }), async (p) => p.evaluate("window.__shpyhun.nav.resetTo({name:'balderdash/home'})")) },
  { id: 'ba-rules', go: nav('balderdash/rules') },
  { id: 'ba-setup', go: nav('balderdash/setup') },
  { id: 'ba-setup-total', go: then(nav('balderdash/setup', '{total:8}'), click(/^Граємо/)) },
  { id: 'ba-word', go: at('') },
  { id: 'ba-word-long', go: at('', { past: 1 }) },
  { id: 'ba-cover', go: at('write(2)') },
  { id: 'ba-cover-many', go: at('write(6)', { players: TEN, past: 1 }) },
  { id: 'ba-write', go: then(at('write(0)'), open) },
  { id: 'ba-write-on', go: then(at('write(4)', { past: 1, then: "st.kit.patchDraft(g,{text:['Людина, яка завжди запізнюється на ярмарок і скуповує все, що залишилося'],opened:true});" }), open) },
  { id: 'ba-menu', go: then(at('write(2)', { past: 1 }), click('Меню гри')) },
  { id: 'ba-menu-swap', go: then(at('write(2)', { past: 1 }), click('Меню гри'), click('Інше слово')) },
  { id: 'ba-read', go: at('write()') },
  { id: 'ba-read-three', go: at('write()', { players: FIVE.slice(0, 3) }) },
  { id: 'ba-read-many', go: at('write()', { players: TEN }) },
  { id: 'ba-vote', go: at('write();vote(2)') },
  { id: 'ba-vote-many', go: at('write();vote(7)', { players: TEN }) },
  { id: 'ba-vote-all', go: at('write();vote()') },
  { id: 'ba-open', go: at("write();vote();open('line')") },
  { id: 'ba-open-told', go: at("write();vote();open('told')") },
  { id: 'ba-open-many', go: at("write();vote();open('line');g=e.reveal(e.reveal(g))", { players: TEN }) },
  { id: 'ba-open-real', go: at("write();vote();open('real')", { past: 1 }) },
  { id: 'ba-open-rest', go: at("write();vote();open('rest')") },
  { id: 'ba-open-rest-many', go: at("write();vote();open('rest')", { players: TEN }) },
  { id: 'ba-score', go: at("write();vote();open('')", { past: 1 }) },
  { id: 'ba-score-many', go: at("write();vote();open('')", { players: TEN, total: 8, past: 5 }) },
  { id: 'ba-course', go: then(at("write();vote();open('')", { players: TEN, total: 8, past: 5 }), async (p) => p.locator('.band .course').click(), async (p) => p.waitForTimeout(400)) },
  { id: 'ba-end', go: at('', { past: 3 }) },
  { id: 'ba-end-many', go: at('', { players: TEN, past: 3 }) },
  { id: 'ba-end-people', go: then(at('', { past: 3 }), async (p) => p.waitForTimeout(900), click('Хто грає')) },
  { id: 'ba-on-lobby', go: online({ admin: true }) },
  { id: 'ba-on-lobby-many', go: online({ players: 10 }) },
  { id: 'ba-on-cover', go: online({ at: 'write' }) },
  { id: 'ba-on-write', go: online({ at: 'write', past: 1 }, open) },
  { id: 'ba-on-wait', go: online({ at: 'write', given: 2 }) },
  { id: 'ba-on-wait-most', go: online({ at: 'write', given: 6, players: 10, admin: true, past: 1 }) },
  { id: 'ba-on-guest', go: online({ at: 'write', guest: true, given: 1 }) },
  { id: 'ba-on-menu', go: online({ at: 'write', given: 3, admin: true, past: 1 }, click(/^Меню гри/)) },
  { id: 'ba-on-vote', go: online({ at: 'vote' }) },
  { id: 'ba-on-vote-pick', go: online({ at: 'vote', players: 10 }, async (p) => p.locator('button.bl-line:enabled').nth(3).click(), async (p) => p.waitForTimeout(300)) },
  { id: 'ba-on-vote-done', go: online({ at: 'vote', given: 2 }) },
  { id: 'ba-on-vote-guest', go: online({ at: 'vote', given: 2, guest: true }) },
  { id: 'ba-on-open', go: online({ at: 'open', admin: true }) },
  { id: 'ba-on-open-told', go: online({ at: 'open', opening: 'told' }) },
  { id: 'ba-on-open-real', go: online({ at: 'open', opening: 'real' }) },
  { id: 'ba-on-score', go: online({ at: 'score', past: 1, admin: true }) },
  // Before the lines are open the sheet has the points of the round before; then those on the page.
  { id: 'ba-on-open-course', go: online({ at: 'open', past: 1, admin: true }, async (p) => p.locator('.band .course').click(), async (p) => p.waitForTimeout(400)) },
  { id: 'ba-on-score-course', go: online({ at: 'score', past: 1, admin: true }, async (p) => p.locator('.band .course').click(), async (p) => p.waitForTimeout(400)) },
  { id: 'ba-on-lost', go: online({ at: 'vote', given: 2, line: 'lost' }) },
  { id: 'ba-on-end', go: online({ at: 'end', admin: true }) },
  { id: 'ba-on-end-guest', go: online({ at: 'end', players: 10 }) },
];
const MUST = BALDERDASH_STATES.map((s) => s.id).filter((id) => /home|setup$|word|cover|write|open|score|end$|wait|guest$/.test(id) && !/menu|many|lobby|vote|rest/.test(id));

export function addBalderdash(states, mustFit) {
  states.push(...BALDERDASH_STATES);
  for (const id of MUST) mustFit.add(id);
}
