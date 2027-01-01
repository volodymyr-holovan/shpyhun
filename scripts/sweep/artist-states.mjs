// States of «Зайвий художник» for scripts/layout-sweep.mjs, built with the app's own modules
// (window.__shpyhun.astore / aengine / athemes, exposed by src/main.tsx in dev builds).

/** A giraffe the way a table draws it: twelve lines, the seventh of which has no idea. */
export const GIRAFFE = [
  [300, 560, 330, 520, 420, 505, 520, 510, 600, 530, 640, 580, 630, 640, 560, 670, 440, 675, 340, 660, 300, 620, 300, 565],
  [610, 535, 640, 440, 660, 330, 680, 220, 700, 180],
  [560, 512, 590, 420, 610, 320, 630, 215, 625, 180],
  [625, 185, 610, 140, 650, 110, 720, 120, 790, 150, 800, 175, 760, 195, 700, 185],
  [335, 655, 330, 740, 340, 830, 325, 900],
  [600, 655, 610, 750, 600, 840, 615, 905],
  [130, 260, 170, 200, 240, 190, 270, 240, 240, 300, 170, 310, 130, 265],
  [420, 672, 425, 760, 415, 850, 430, 900],
  [300, 570, 250, 610, 240, 680, 260, 720, 235, 735],
  [645, 112, 640, 70, 655, 60, 660, 110, 690, 112, 695, 65, 710, 72, 705, 115],
  [380, 560, 400, 545, 425, 560, 415, 590, 385, 590, 380, 562, 470, 600, 500, 580, 525, 605, 500, 630, 470, 602],
  [90, 915, 220, 900, 420, 912, 640, 900, 860, 915, 930, 905],
];
const FIVE = "['Оля','Тарас','Ліза','Максим','Соломія']";
const TWELVE = "['Оля','Тарас','Ліза','Максим','Олександра Вікторівна','Іван','Соломія','Юрко','Бабуся Ганна','Дмитро','Катя','Петро']";

/** Put a game on screen: `steps` is JS over g = the game, e = the engine, draw(n) = n lines more. */
const at = (steps = '', players = FIVE, cfg = '{}') => async (p) => {
  await p.waitForFunction(() => window.__shpyhun?.astore, null, { timeout: 15000 });
  await p.evaluate(`(async()=>{const H=window.__shpyhun;const st=H.astore,e=H.aengine,nav=H.nav;
    const cfg=${cfg};const lines=${JSON.stringify(GIRAFFE)};
    let {game:g}=e.createGame({players:${players},odd:1,laps:2,themes:H.athemes.allThemes.value.slice(0,1),...cfg},{oddRounds:[],lastFirst:null},Date.now());
    g={...g,word:'Жирафа',odd:${players}.length>8?[4,8]:[3],first:0,...cfg.over};
    const deal=()=>{while(g.phase==='deal')g=e.dealNext(e.recordOpen(g,g.dealIdx))};
    const draw=(n)=>{deal();for(let i=0;i<n;i++)g=e.addLine(g,lines[g.lines.length%lines.length])};
    const all=()=>draw(e.linesInAll(g)-g.lines.length);
    ${steps};
    nav.resetTo({name:'artist/home'});await new Promise((r)=>setTimeout(r,60));st.game.value=g;nav.navigate({name:'artist/game'})})()`);
  await p.waitForTimeout(700);
};
const nav = (route, setup = '{}') => async (p) => {
  await p.waitForFunction(() => window.__shpyhun?.astore, null, { timeout: 15000 });
  await p.evaluate(`(()=>{const H=window.__shpyhun;H.astore.endGame();H.astore.patchSetup({count:6,odd:0,laps:0,off:[],useNames:false,...${setup}});H.nav.resetTo({name:'artist/home'});${route ? `H.nav.navigate({name:'${route}'})` : ''}})()`);
  await p.waitForTimeout(350);
};
const click = (name) => async (p) => {
  await p.getByRole('button', { name }).first().click({ timeout: 3000 });
  await p.waitForTimeout(400);
};
const then = (...fns) => async (p) => {
  for (const f of fns) await f(p);
};
/** A line drawn with the mouse, waiting on the sheet. */
const line = async (p) => {
  const b = await p.locator('.paper__area').boundingBox();
  await p.mouse.move(b.x + b.width * 0.2, b.y + b.height * 0.3);
  await p.mouse.down();
  for (let i = 1; i <= 24; i++) await p.mouse.move(b.x + b.width * (0.2 + i * 0.025), b.y + b.height * (0.3 + 0.2 * Math.sin(i / 3)));
  await p.mouse.up();
  await p.waitForTimeout(350);
};
const pad = async (p) => {
  await p.waitForTimeout(700);
  await p.locator('.reveal-pad').first().click();
  await p.waitForTimeout(350);
};
/** An online room from a still preview (src/games/artist/online/screens/preview.ts), built with the real rules. */
const online = (state, ...after) => async (p) => {
  await p.evaluate(`(async()=>{const m=await import('/src/games/artist/online/screens/preview.ts');m.showArtistOnline(${JSON.stringify(state)},${JSON.stringify(GIRAFFE)})})()`);
  await p.waitForTimeout(500);
  for (const f of after) await f(p);
};
const cleanup = async (p) => p.evaluate(`window.__shpyhun.astore.endGame()`);

export const ARTIST_STATES = [
  { id: 'art-home', go: nav() },
  { id: 'art-home-resume', go: then(at('draw(3)'), async (p) => p.evaluate(`window.__shpyhun.nav.resetTo({name:'artist/home'})`)), after: cleanup },
  { id: 'art-setup', go: nav('artist/setup') },
  { id: 'art-setup-more', go: nav('artist/setup', "{count:12,odd:3,laps:1,off:['food','home','jobs']}") },
  { id: 'art-setup-odd', go: then(nav('artist/setup', '{count:12}'), click(/^Серед нас/)) },
  { id: 'art-setup-odd-few', go: then(nav('artist/setup', '{count:4}'), click(/^Серед нас/)) },
  { id: 'art-setup-laps', go: then(nav('artist/setup'), click(/^Малюємо/)) },
  { id: 'art-setup-themes', go: then(nav('artist/setup', "{off:['food']}"), click(/^Загадуємо/)) },
  { id: 'art-rules', go: nav('artist/rules') },
  { id: 'art-deal', go: at('g=e.dealNext(e.recordOpen(g,0))'), after: cleanup },
  { id: 'art-deal-card', go: then(at("g={...g,word:'Фламінго',odd:[2]}"), pad), after: cleanup },
  { id: 'art-deal-odd', go: then(at('g={...g,odd:[0]}', TWELVE), pad), after: cleanup },
  { id: 'art-deal-seen', go: at('g=e.recordOpen(g,0)'), after: cleanup },
  { id: 'art-draw-first', go: at('deal()'), after: cleanup },
  { id: 'art-draw', go: at('draw(6)'), after: cleanup },
  { id: 'art-course', go: then(at('draw(6)', TWELVE), async (p) => p.locator('.band .course').click(), async (p) => p.waitForTimeout(400)), after: cleanup },
  { id: 'art-draw-line', go: then(at('draw(3)', TWELVE), line), after: cleanup },
  { id: 'art-draw-last', go: then(at('draw(9)'), line), after: cleanup },
  { id: 'art-draw-long', go: at('draw(28)', TWELVE, '{laps:3}'), after: cleanup },
  { id: 'art-menu', go: then(at('draw(6)'), click('Меню гри')), after: cleanup },
  { id: 'art-menu-card', go: then(at('draw(6)', TWELVE), click('Меню гри'), click('Моя картка')), after: cleanup },
  { id: 'art-menu-redeal', go: then(at('draw(6)'), click('Меню гри'), click('Роздати ще раз')), after: cleanup },
  { id: 'art-talk', go: at('all()'), after: cleanup },
  { id: 'art-talk-one', go: then(at('all()'), click(/^Максим/)), after: cleanup },
  { id: 'art-talk-many', go: at('all();g=e.recordCheck(e.recordCheck(g,4),8)', TWELVE), after: cleanup },
  { id: 'art-vote', go: at('all();g=e.callVote(g)'), after: cleanup },
  { id: 'art-vote-odd', go: at("all();g=e.openAnswer(e.callVote(g),'odd')", TWELVE), after: cleanup },
  { id: 'art-vote-word', go: at("all();g=e.openAnswer(e.callVote(g),'word')"), after: cleanup },
  { id: 'art-end', go: then(at("all();g=e.openAnswer(e.openAnswer(e.callVote(g),'odd'),'word')"), (p) => p.waitForTimeout(2900)), after: cleanup },
  { id: 'art-end-many', go: then(at("all();g=e.openAnswer(e.openAnswer(e.callVote({...g,word:'Космічний корабель'}),'odd'),'word')", TWELVE), (p) => p.waitForTimeout(2900)), after: cleanup },
  { id: 'art-on-lobby', go: online({ admin: true }) },
  { id: 'art-on-lobby-many', go: online({ players: 12, laps: 1 }) },
  { id: 'art-on-deal', go: online({ at: 'deal', seat: 2 }) },
  { id: 'art-on-deal-card', go: online({ at: 'deal', seat: 1 }, pad) },
  { id: 'art-on-ready', go: online({ at: 'ready', admin: true, players: 12 }) },
  { id: 'art-on-guest', go: online({ at: 'ready', guest: true }) },
  { id: 'art-on-draw-first', go: online({ at: 'draw', lines: 0 }) },
  { id: 'art-on-draw-mine', go: online({ at: 'draw', lines: 5 }, line) },
  { id: 'art-on-draw', go: online({ at: 'draw', lines: 6, players: 12 }) },
  { id: 'art-on-draw-guest', go: online({ at: 'draw', lines: 3, guest: true }) },
  { id: 'art-on-draw-away', go: online({ at: 'draw', lines: 7, admin: true, away: true }) },
  { id: 'art-on-line', go: online({ at: 'draw', lines: 6, line: 'host' }) },
  { id: 'art-on-menu', go: online({ at: 'draw', lines: 6, admin: true }, click(/^Меню гри/)) },
  { id: 'art-on-talk', go: online({ at: 'talk', admin: true }) },
  { id: 'art-on-talk-many', go: online({ at: 'talk', players: 12, laps: 1 }) },
  { id: 'art-on-ballot', go: online({ at: 'ballot' }) },
  { id: 'art-on-ballot-pick', go: online({ at: 'ballot', players: 12, laps: 1 }, click(/^Марія/)) },
  { id: 'art-on-ballot-voted', go: online({ at: 'ballot', admin: true, voted: true, players: 12, laps: 1 }) },
  { id: 'art-on-tally', go: online({ at: 'tally', admin: true, players: 12, laps: 1 }) },
  { id: 'art-on-tie', go: online({ at: 'tie', admin: true, players: 6 }) },
  { id: 'art-on-answers', go: online({ at: 'answers', admin: true, players: 12, laps: 1 }) },
  { id: 'art-on-end', go: online({ at: 'end', admin: true }, (p) => p.waitForTimeout(2900)) },
  { id: 'art-on-end-player', go: online({ at: 'end', players: 12, laps: 1 }, (p) => p.waitForTimeout(2900)) },
];

const MUST = ARTIST_STATES.map((s) => s.id).filter((id) => /home|deal|draw|talk|vote|end|ready|ballot|tally|tie|answers/.test(id));

export function addArtist(states, mustFit) {
  states.push(...ARTIST_STATES);
  for (const id of MUST) mustFit.add(id);
}
