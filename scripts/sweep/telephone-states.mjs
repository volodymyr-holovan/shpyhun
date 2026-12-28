// States of «Зіпсований телефон» for scripts/layout-sweep.mjs, built with the app's own modules
// (window.__shpyhun.pstore / pchain / psketch, exposed by src/main.tsx in dev builds).

const oval = (cx, cy, rx, ry, from = 0, to = 2 * Math.PI, n = 28) => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n).flatMap((a) => [Math.round(cx + rx * Math.cos(a) + 5 * Math.sin(3 * a)), Math.round(cy + ry * Math.sin(a) + 5 * Math.cos(2 * a))]);
const zigzag = (x1, x2, y1, y2, n) => Array.from({ length: n }, (_, i) => [Math.round(x1 + ((x2 - x1) * i) / (n - 1)), i % 2 ? y2 : y1]).flat();

/** Drawings the way a table makes them: [pencil, wide, points]. */
export const DRAWINGS = {
  penguin: [
    [0, 0, oval(360, 470, 170, 270)], [0, 0, oval(360, 170, 110, 105)], [0, 0, oval(360, 520, 105, 190)], [0, 0, [320, 150, 322, 152]], [0, 0, [398, 150, 400, 152]],
    [2, 1, [355, 190, 450, 215, 360, 235]], [2, 1, [290, 740, 230, 790, 330, 790]], [2, 1, [420, 740, 400, 795, 500, 790]],
    [0, 1, [520, 420, 640, 470]], [0, 0, [650, 470, 760, 455]], [0, 1, oval(840, 480, 110, 34, 0, Math.PI)], [0, 1, [730, 480, 950, 478]], [2, 1, oval(840, 440, 26, 18)],
    [1, 0, zigzag(740, 940, 640, 540, 11)], [0, 0, [700, 660, 970, 655]],
  ],
  waiter: [
    [0, 0, oval(420, 220, 100, 100)], [0, 0, [420, 320, 415, 620]], [0, 0, [415, 620, 330, 850]], [0, 0, [415, 620, 505, 850]], [0, 0, [418, 400, 300, 520]], [0, 0, [418, 400, 620, 360, 700, 300]],
    [5, 1, oval(720, 270, 130, 26)], [1, 1, oval(700, 215, 34, 30)], [3, 1, oval(770, 215, 30, 32)], [0, 1, [395, 345, 445, 375, 445, 345, 395, 375, 395, 345]],
    [0, 0, [385, 200, 387, 202]], [0, 0, [455, 200, 457, 202]], [0, 0, oval(420, 245, 45, 26, 0.2, Math.PI - 0.2, 10)], [4, 0, zigzag(120, 900, 880, 900, 14)],
  ],
  juggler: [
    [4, 0, oval(500, 330, 90, 95)], [4, 1, [500, 430, 500, 680]], [4, 1, [500, 680, 420, 880]], [4, 1, [500, 680, 590, 880]], [4, 1, [500, 480, 330, 420, 300, 330]], [4, 1, [500, 480, 680, 420, 710, 330]],
    [1, 1, oval(300, 190, 40, 40)], [1, 1, oval(430, 100, 40, 40)], [1, 1, oval(590, 95, 40, 40)], [1, 1, oval(710, 200, 40, 40)], [3, 0, zigzag(100, 900, 930, 900, 30)],
  ],
};
const NAMES = "['Оля','Тарас','Ліза','Максим','Соломія']";
const TWELVE = "['Оля','Тарас','Ліза','Максим','Олександра Вікторівна','Іван','Соломія','Юрко','Бабуся Ганна','Дмитро','Катя','Петро']";
const SAID = ['Офіціант несе фрукти', 'Дядько жонглює помідорами', 'Клоун дуже радий, що прийшла весна і можна гуляти в парку', 'Хтось заліз на дерево', 'Кіт'];

/** Put a chain on screen: `steps` is JS over g = the game, e = the engine, go(n) = n turns. */
const at = (steps = '', { players = NAMES, sec = 0, task = 'Пінгвін смажить яєчню', then = '' } = {}) => async (p) => {
  await p.waitForFunction(() => window.__shpyhun?.pstore, null, { timeout: 15000 });
  await p.evaluate(`(async()=>{const H=window.__shpyhun;const st=H.pstore,e=H.pchain,sk=H.psketch,nav=H.nav;
    const pics=${JSON.stringify(Object.values(DRAWINGS))}.map((d)=>d.reduce((c,[pen,wide,pts])=>sk.addStroke(c,pen,!!wide,pts),''));
    const said=${JSON.stringify(SAID)};
    let g=e.createGame({players:${players},first:0,sec:${sec},task:{text:${JSON.stringify(task)},at:[0,0]}},Date.now(),'t1');
    const go=(n)=>{for(let i=0;i<n;i++){const k=g.links.length;g=e.passOn(g,e.nextKind(g.links)==='draw'?pics[(k>>1)%pics.length]:said[(k>>1)%said.length])}};
    ${steps};
    nav.resetTo({name:'telephone/home'});await new Promise((r)=>setTimeout(r,60));st.game.value=g;st.draft.value={id:'',step:-1,text:'',used:0,opened:false};${then}nav.navigate({name:'telephone/game'})})()`);
  await p.waitForTimeout(700);
};
const nav = (route, setup = '{}') => async (p) => {
  await p.waitForFunction(() => window.__shpyhun?.pstore, null, { timeout: 15000 });
  await p.evaluate(`(()=>{const H=window.__shpyhun;H.pstore.endGame();H.pstore.patchSetup({count:6,sec:0,useNames:false,...${setup}});H.nav.resetTo({name:'telephone/home'});${route ? `H.nav.navigate({name:'${route}'})` : ''}})()`);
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
/** The work begun: the drawing so far is put under the cover. */
const DRAWN = "st.draft.value={id:'t1',step:g.step,text:pics[0],used:0,opened:true};";

/** An online room from a still preview (src/games/telephone/online/screens/preview.ts), built with the real rules. */
const online = (state, ...after) => async (p) => {
  await p.evaluate(`(async()=>{const m=await import('/src/games/telephone/online/screens/preview.ts');m.showTelephoneOnline(${JSON.stringify(state)},${JSON.stringify(Object.values(DRAWINGS))})})()`);
  await p.waitForTimeout(500);
  for (const f of after) await f(p);
};

export const TELEPHONE_STATES = [
  { id: 'tel-home', go: nav('') },
  { id: 'tel-home-resume', go: then(at('go(2)'), async (p) => p.evaluate("window.__shpyhun.nav.resetTo({name:'telephone/home'})")) },
  { id: 'tel-rules', go: nav('telephone/rules') },
  { id: 'tel-setup', go: nav('telephone/setup') },
  { id: 'tel-setup-time', go: then(nav('telephone/setup', '{sec:90}'), click(/На хід даємо/)) },
  { id: 'tel-cover', go: at('go(2)') },
  { id: 'tel-cover-first', go: at('') },
  { id: 'tel-cover-many', go: at('go(4);g=e.passOn(g,null);go(2)', { players: TWELVE }) },
  { id: 'tel-draw', go: then(at('', { sec: 60 }), open) },
  { id: 'tel-draw-on', go: then(at('go(2)', { then: DRAWN }), open) },
  { id: 'tel-draw-long', go: then(at('', { players: TWELVE, task: 'Водій автобуса штовхає візок у супермаркеті' }), open) },
  { id: 'tel-draw-wide', go: then(at('', { then: DRAWN }), open, click('Тонка лінія'), async (p) => p.getByRole('radio', { name: 'Червоний' }).click()) },
  { id: 'tel-say', go: then(at('go(1)', { sec: 120 }), open) },
  { id: 'tel-say-long', go: then(at('go(1)', { players: TWELVE }), open, async (p) => p.locator('textarea').fill('Клоун дуже радий, що прийшла весна і можна гуляти в парку')) },
  { id: 'tel-say-up', go: then(at('go(1)', { sec: 60, then: "st.draft.value={id:'t1',step:1,text:'Кіт',used:60000,opened:true};" }), open) },
  { id: 'tel-menu', go: then(at('go(2)', { then: DRAWN }), open, click('Меню гри')) },
  { id: 'tel-table', go: at('go(5)') },
  { id: 'tel-show-task', go: at('go(5);g=e.showNext(g)') },
  { id: 'tel-show-said', go: at('go(5);g=e.showNext(e.showNext(g))') },
  { id: 'tel-show-long', go: at('go(12);g=e.showNext(g);for(let i=0;i<5;i++)g=e.showNext(g)', { players: TWELVE, task: 'Водій автобуса штовхає візок у супермаркеті' }) },
  { id: 'tel-end', go: at('go(4);g=e.showNext(g);while(g.phase!=="end")g=e.showNext(g)', { players: "['Оля','Тарас','Ліза','Максим']" }) },
  { id: 'tel-end-many', go: at('go(12);g=e.showNext(g);while(g.phase!=="end")g=e.showNext(g)', { players: TWELVE, task: 'Водій автобуса штовхає візок у супермаркеті' }) },
  { id: 'tel-end-large', go: then(at('go(5);g=e.showNext(g);while(g.phase!=="end")g=e.showNext(g)'), click(/^Збільшити/)) },
  { id: 'tel-end-nothing', go: at('while(g.phase==="turn")g=e.passOn(g,null)') },
  { id: 'tel-on-lobby', go: online({ admin: true, sec: 90 }) },
  { id: 'tel-on-lobby-many', go: online({ players: 12 }) },
  { id: 'tel-on-cover', go: online({ at: 'work', sec: 90, left: 71 }) },
  { id: 'tel-on-cover-say', go: online({ at: 'work', steps: 1, players: 12 }) },
  { id: 'tel-on-draw', go: online({ at: 'work', sec: 90, left: 71 }, open) },
  { id: 'tel-on-draw-on', go: online({ at: 'work', steps: 2, players: 12, admin: true }, open) },
  { id: 'tel-on-say', go: online({ at: 'work', steps: 1, sec: 60, left: 9 }, open) },
  { id: 'tel-on-say-missing', go: online({ at: 'work', steps: 1, missing: true }, open) },
  { id: 'tel-on-wait', go: online({ at: 'work', given: 2 }) },
  { id: 'tel-on-wait-most', go: online({ at: 'work', given: 8, players: 12, admin: true }) },
  { id: 'tel-on-guest', go: online({ at: 'work', given: 1, guest: true }) },
  { id: 'tel-on-menu', go: online({ at: 'work', steps: 1, given: 3, admin: true }, click(/^Меню гри/)) },
  { id: 'tel-on-ready', go: online({ at: 'show', shown: 0, admin: true }) },
  { id: 'tel-on-show-task', go: online({ at: 'show', shown: 1, admin: true }) },
  { id: 'tel-on-show-said', go: online({ at: 'show', chain: 1, shown: 3 }) },
  { id: 'tel-on-show-missing', go: online({ at: 'show', chain: 1, shown: 2, missing: true }) },
  { id: 'tel-on-show-lost', go: online({ at: 'show', chain: 1, shown: 4, line: 'lost' }) },
  { id: 'tel-on-chain', go: online({ at: 'show', chain: 1, shown: 99, admin: true, players: 12 }) },
  { id: 'tel-on-free', go: online({ at: 'free', admin: true, players: 12 }) },
  { id: 'tel-on-free-guest', go: online({ at: 'free', guest: true }) },
  { id: 'tel-on-nothing', go: online({ at: 'free', empty: true, admin: true }) },
];
const MUST = TELEPHONE_STATES.map((s) => s.id).filter((id) => /home|setup$|cover|draw|say|table|show|end|wait|guest|ready|chain|free|nothing/.test(id) && !/menu|large|lobby/.test(id));

export function addTelephone(states, mustFit) {
  states.push(...TELEPHONE_STATES);
  for (const id of MUST) mustFit.add(id);
}
