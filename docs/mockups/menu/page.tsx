/** The page for the owner: every menu alive beside what it is and where it is weak. */
import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Phone } from './protos';
import type { Count } from './games';

type Bit = string | [text: string, href: string];
interface Idea { id: string; name: string; text: Bit[][] }

const IDEAS: Idea[] = [
  {
    id: 'live', name: 'Жива ковдра',
    text: [
      ['Усі ігри лежать клаптиками на одному екрані, а внизу, під великим пальцем, стоїть речення про ваш вечір. Торкніться підкресленого «пограти» й оберіть «посперечатися»: ігри, що не підходять, згаснуть на своїх місцях. Нічого не перестрибує, і згаслу гру теж можна відкрити.'],
      ['Це теперішнє меню, яке навчилося вміщати тридцять ігор і радити. Про ', ['UFO 50', 'https://www.pcgamer.com/games/action/ufo-50-review/'], ' з її п’ятдесятьма іграми в сітці PC Gamer пише, що роздивлятися меню там цікаво не менше, ніж грати.'],
      ['Клаптики дрібні: на найменшому телефоні назви мають 14 пікселів, а поле 40 пікселів заввишки. Шістдесят ігор без гортання вмістить лише звичайний телефон, маленький покаже половину.'],
    ],
  },
  {
    id: 'bill', name: 'Афіша',
    text: [
      ['Афіша, набрана дерев’яним шрифтом. У що граєте найчастіше, те стоїть вище й надруковане більшим, а далі рядки дрібнішають, як імена артистів у другому відділі.'],
      ['Тут майже все робить сама типографіка, тож нову гру можна додати й без малюнка. Живу ручну верстку й фактуру ', ['Creative Bloq', 'https://www.creativebloq.com/design/graphic-design/texture-warmth-and-tactile-rebellion-the-big-graphic-design-trends-for-2026'], ' назвав серед головних напрямів 2026 року.'],
      ['Порядок залежить від ваших партій, тому гра з часом переїжджає. Нове внизу легко проґавити, йому знадобиться позначка.'],
    ],
  },
  {
    id: 'talk', name: 'Розмова',
    text: [
      ['Меню говорить те, що й так кажуть за столом: скільки нас, чого хочемо, чи є час. Ігри, які підходять, стоять на повну висоту, решта темніє внизу. У ', ['Megapicker від Jackbox', 'https://jackboxgames.com/blog/introducing-the-jackbox-megapicker'], ' ігри так само добирають фільтрами, тільки там це панель, а тут одне речення.'],
      ['Хто вже знає свою гру, мусить гортати або шукати. І скласти це речення доведеться заново кожною мовою, бо слова в ньому відмінюються.'],
    ],
  },
  {
    id: 'abc', name: 'Абетка',
    text: [
      ['Буквар: літера на пів екрана, біля неї звір, поруч назви. Смужкою праворуч можна вести пальцем. За взірець узято українські абетки з малюнком до кожної літери, найвідоміша з них ', ['Нарбутова', 'https://uk.wikipedia.org/wiki/Українська_абетка_(1917)'], '.'],
      ['Гру, назву якої пам’ятаєш, видно за секунду, і нова сама знаходить своє місце. А от що пограти, абетка не підкаже. До того ж звірі не починаються зі своєї літери: біля «А» стоїть такса, бо вона з гри «Аукціон».'],
    ],
  },
  {
    id: 'pile', name: 'Стос',
    text: [
      ['Полиці з коробками, на які дивишся збоку. Що довша партія, то довша коробка, тож тривалість видно без жодної цифри. На дошці полиці написано, які це ігри.'],
      ['Коробки на полиці є і в ', ['Cibby', 'https://apps.apple.com/app/id6790582307'], ', застосунку для колекцій відеоігор, але там вони тривимірні. Наші пласкі, з кольором і звіром гри.'],
      ['На тридцять ігор треба майже три екрани, і гравці мають погодитися з тим, що «Бункер» належить до суперечок, а «Мафія» до ролей.'],
    ],
  },
  {
    id: 'deck', name: 'Колода',
    text: [
      ['Одна гра на весь екран, а під пальцем корінці решти: ведеш по них, і плакати перегортаються. Дотик до краю плаката робить те саме. Так само на весь екран показує кожну гру ', ['меню Playdate', 'https://podcast.play.date/episodes/s01e25/transcript'], '.'],
      ['Відкривається на останній грі, і «Грати» вже під пальцем. Ніде звірі не виглядають краще.'],
      ['Назв решти не видно, доки не перегорнеш. Із шістдесятьма іграми корінець має шість пікселів, і вцілити в потрібний важко.'],
    ],
  },
  {
    id: 'evening', name: 'Програма вечора',
    text: [
      ['Меню саме складає вечір: щось для початку, головну гру й щось наостанок. Вище поле означає довшу партію, стрілки міняють одну гру й не чіпають решти. Нижче лежать усі ігри, що підходять вашій компанії.'],
      ['У ', ['51 Worldwide Games', 'https://www.videogameschronicle.com/reviews/51-worldwide-games-clubhouse/'], ' фігурки з різних країн теж радять свої добірки ігор. Це добре для тих, хто ще нічого тут не знає. Але більшість сідає за одну гру, а не за три.'],
    ],
  },
  {
    id: 'land', name: 'Від неба до нори',
    text: [
      ['Одна висока картина, де кожен звір живе на своєму місці: ворона на дроті, сова на гілці, хом’як у норі, кит на дні. Гру запам’ятовуєш місцем: «та, що в норі».'],
      ['Її хочеться роздивлятися, але це й найдорожчий варіант. Кожну нову гру треба домальовувати в картину, колір гри видно лише тоді, коли її відкрито, а місце звіра нічого не каже про саму гру.'],
    ],
  },
  {
    id: 'now', name: 'Як зараз',
    text: [
      ['Для порівняння: сторінка, яку застосунок уже показує, коли ігор більше, ніж вміщає меню. Пошук, три кнопки, улюблені й полиці. Вона працює, але на тридцять ігор тягнеться п’ять екранів, а одразу видно чотири.'],
    ],
  },
];

const SIZES = { small: ['Малий', 320, 568], usual: ['Звичайний', 390, 780], tablet: ['Планшет', 768, 960] } as const;
type Size = keyof typeof SIZES;

function Switch<T extends string | number>({ label, list, now, set }: { label: string; list: ReadonlyArray<readonly [T, string]>; now: T; set: (v: T) => void }) {
  return (
    <div class="switch" role="group" aria-label={label}>
      <span>{label}</span>
      {list.map(([v, text]) => <button type="button" key={v} aria-pressed={v === now} onClick={() => set(v)}>{text}</button>)}
    </div>
  );
}

function Page() {
  const [count, setCount] = useState<Count>(30);
  const [size, setSize] = useState<Size>('usual');
  const [room, setRoom] = useState(document.documentElement.clientWidth);
  useEffect(() => {
    const see = () => setRoom(document.documentElement.clientWidth);
    addEventListener('resize', see);
    return () => removeEventListener('resize', see);
  }, []);
  const [, w, h] = SIZES[size];
  // On a phone a strip of the page stays free beside the frame, to move the page itself by.
  const width = Math.min(w, room < 860 ? room - 56 : room);
  return (
    <>
      <div class="bar">
        <Switch label="Ігор" list={[[10, '10'], [30, '30'], [60, '60']]} now={count} set={setCount} />
        {room > 500 && <Switch label="Екран" list={(Object.keys(SIZES) as Size[]).map((k) => [k, SIZES[k][0]] as const)} now={size} set={setSize} />}
      </div>
      {IDEAS.map((i, k) => (
        <section key={i.id} id={i.id} class={`idea ${k === 0 ? 'is-first' : ''} ${size === 'tablet' && room > 800 ? 'is-wide' : ''}`}>
          <div class="idea__phone"><Phone key={`${i.id}${count}${size}`} id={i.id} count={count} w={width} h={h} /></div>
          <div class="idea__text">
            <h2>{i.name}</h2>
            {i.text.map((p, n) => <p key={n}>{p.map((f) => (typeof f === 'string' ? f : <a href={f[1]} target="_blank" rel="noreferrer">{f[0]}</a>))}</p>)}
          </div>
        </section>
      ))}
    </>
  );
}

render(<Page />, document.getElementById('ideas')!);
