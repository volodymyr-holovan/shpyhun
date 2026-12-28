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
const chip = (k) => async (p) => {
  await p.locator('.games-chips .chip').nth(k).click();
  await p.waitForTimeout(200);
};

export function addMenu(STATES) {
  STATES.push(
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
