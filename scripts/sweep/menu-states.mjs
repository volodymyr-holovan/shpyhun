// Layout-sweep states of the page of games (docs/concepts/17-many-games.md): as it is behind the
// magnifier today, and as the menu of thirty-six games, thirty of them stand-ins with real names.
const nav = 'window.__shpyhun.nav';

/** Names of party games people play here: short, long, of three words. */
const NAMES = ['Крокодил', 'Фанти', 'Правда чи дія', 'Хто я?', 'Контакт', 'Міста', 'Уно', 'Я ніколи не', 'Дві правди і брехня', 'Найгірша порада', 'Слово на літеру', 'Монополіст', 'Детектив', 'П’ять секунд', 'Вгадай мелодію', 'Кіно без слів', 'Правда за гроші', 'Кубики', 'Скарбничка', 'Старий замок', 'Вежа', 'Пантоміма наосліп', 'Хто брехун', 'Енциклопедія', 'Літери', 'Імпровізація', 'Шепіт', 'Суд', 'Аукціон', 'Відображення'];
const KINDS = ['moves', 'cards', 'talk', 'words', 'quiz', 'roles'];
const TAGS = [['loud', 'short'], ['adult', 'long'], ['quiet', 'kids'], ['teams', 'loud']];

const go = (js, { fav = [], last = [], text = '', filter = {}, route = 'games', many = false } = {}) => async (p) => {
  await p.evaluate(`(async()=>{
    const [r,g,i,f,m]=await Promise.all(['/src/games/registry.ts','/src/core/state/games.ts','/src/core/i18n/index.ts','/src/core/logic/shelf.ts','/src/core/screens/Menu.tsx'].map((x)=>import(x)));
    const n=${nav};
    n.resetTo({name:'settings'});
    g.favourites.value=${JSON.stringify(fav)};g.lastPlayed.value=${JSON.stringify(last)};
    g.wanted.value={text:${JSON.stringify(text)},filter:{...f.NO_FILTER,...${JSON.stringify(filter)}}};
    if(${many}){
      const names=${JSON.stringify(NAMES)},kinds=${JSON.stringify(KINDS)},tags=${JSON.stringify(TAGS)};
      i.addTexts('many',{uk:Object.fromEntries(names.map((x,k)=>['g'+k,x]))});
      // A stand-in borrows the colour and the picture of a real game: its id goes into the class of the field.
      r.standIns.value=names.map((x,k)=>{const o=r.GAMES[(k*5+2)%r.GAMES.length];return{...o,id:o.id+' many-'+k,titleKey:'many.g'+k,kind:kinds[k%kinds.length],tags:tags[k%tags.length],players:[2+k%5,6+(k*7)%30],hasUnfinished:()=>false}});
    } else r.standIns.value=[];
    await m.gamesPage.load();
    n.resetTo({name:'menu'});
    if(${JSON.stringify(route)}==='games')n.navigate({name:'games'});
  })()`);
  await p.waitForTimeout(text ? 350 : 120);
  if (js) await js(p);
};
/** Patch notes: the menu as after an update, the story at one of its pages, the list of all versions. */
const news = (route, at = 0) => async (p) => {
  await p.evaluate(`(async()=>{const [s,st,m]=await Promise.all(['/src/core/state/news.ts','/src/core/news/strip.tsx','/src/core/screens/Menu.tsx'].map((x)=>import(x)));
    const n=${nav};n.resetTo({name:'settings'});
    if(${route === 'menu'})s.bootNews(new Map([['settings','{}']]),()=>null);
    m.newsStrip.view=st.NewsStrip;await m.newsPage.load();n.resetTo({name:'menu'});
    if(${route !== 'menu'})n.navigate({name:'${route}'})})()`);
  await p.waitForTimeout(150);
  for (let i = 0; i < at; i++) {
    await p.locator('.news .btn--primary').click();
    await p.waitForTimeout(450);
  }
};
const read = async (p) => p.evaluate(`import('/src/core/state/news.ts').then((m)=>m.newsSeen())`);
const sheetOf = (name) => async (p) => {
  await p.evaluate(`(async()=>{const n=${nav};n.resetTo({name:'menu'});${name === 'feedback' ? "const f=await import('/src/core/ui/feedback.tsx');f.askFeedback('mafia')" : ''}})()`);
  if (name === 'room') await p.locator('.menu__room').click();
  await p.waitForTimeout(700);
};
const shut = async (p) => {
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);
};
const chip = (k) => async (p) => {
  await p.locator('.games-chips .chip').nth(k).click();
  await p.waitForTimeout(200);
};

export function addMenu(STATES) {
  STATES.push(
    { id: 'news-menu', go: news('menu'), after: read },
    ...[0, 1, 2, 3, 4, 5, 6].map((at) => ({ id: `news-${at + 1}`, go: news('news', at), after: read })),
    { id: 'news-versions', go: news('versions'), after: read },
    { id: 'sheet-feedback', go: sheetOf('feedback'), after: shut },
    { id: 'sheet-room', go: sheetOf('room'), after: shut },
    { id: 'games', go: go() },
    { id: 'games-yours', go: go(null, { fav: ['telephone', 'spy'], last: ['mafia'] }) },
    { id: 'games-people', go: go(chip(0)) },
    { id: 'games-kind', go: go(chip(1), { filter: { kind: 'draw', tags: ['quiet'] } }) },
    { id: 'games-chosen', go: go(null, { fav: ['artist'], filter: { kind: 'draw', tags: ['quiet', 'short'], people: { min: 7, max: 7 } } }) },
    { id: 'games-find', go: go(null, { text: 'один малює, інший пише, що бачить' }) },
    { id: 'games-none', go: go(null, { text: 'футбол' }) },
    { id: 'games-none-but', go: go(null, { text: 'нас восьмеро, щось про футбол без малювання' }) },
    { id: 'games-none-chip', go: go(null, { filter: { kind: 'talk', fav: true }, fav: ['spy'] }) },
    { id: 'menu-many', go: go(null, { many: true, route: 'menu', fav: ['spy', 'telephone'], last: ['tlumach many-1', 'mafia'] }) },
    { id: 'menu-many-find', go: go(null, { many: true, route: 'menu', text: 'малювати' }) },
    { id: 'menu-many-kind', go: go(chip(1), { many: true, route: 'menu' }), after: go(null, { route: 'menu' }) },
  );
}
