/**
 * The games of the menu prototypes: the ten real ones and twenty (or fifty) stand-ins, whose lines
 * and lengths are made up to see how a menu holds them. `ink`: what is written on the ground, paper or shade.
 */
export type Kind = 'roles' | 'talk' | 'words' | 'draw' | 'quiz' | 'moves' | 'cards';
export type Home = 'sky' | 'tree' | 'land' | 'hole' | 'water';

export interface Game {
  id: string;
  name: string;
  kind: Kind;
  players: readonly [number, number];
  min: number;
  line: string;
  ground: string;
  shade: string;
  ink: 'paper' | 'shade';
  /** A dark animal on a light ground: a white one would be lost there. */
  dark?: boolean;
  beast: string;
  home: Home;
  real?: boolean;
}

export const KINDS: Record<Kind, string> = {
  roles: 'Ролі й блеф',
  talk: 'Суперечки',
  words: 'Слова',
  draw: 'Малюнки',
  quiz: 'Знання',
  moves: 'Рухи',
  cards: 'Карти й кубики',
};

type Row = [name: string, beast: string, home: Home, kind: Kind, from: number, to: number, min: number, line: string, ground: string, shade: string, ink: 'paper' | 'shade'];

const REAL: Row[] = [
  ['Шпигун', 'crow', 'sky', 'roles', 3, 99, 10, 'Усі знають місце, а один удає', '#1d6b5a', '#08271f', 'paper'],
  ['Мафія', 'sheep', 'land', 'roles', 5, 30, 40, 'Місто шукає вовка серед своїх', '#7d1d3b', '#2a0b18', 'paper'],
  ['Бункер', 'hamster', 'hole', 'talk', 4, 16, 45, 'Доведіть, що місце під землею ваше', '#e6a321', '#2b1704', 'shade'],
  ['Alias', 'parrot', 'tree', 'words', 4, 30, 25, 'Поясніть слово, але не назвіть його', '#2350bc', '#101f52', 'paper'],
  ['Зайвий художник', 'hen', 'land', 'draw', 3, 12, 10, 'Усі малюють одне, а хтось не знає що', '#a9bb3f', '#2a330b', 'shade'],
  ['Зіпсований телефон', 'elephant', 'land', 'draw', 3, 12, 20, 'Малюнок, опис і знову малюнок', '#f0a2b4', '#3c162c', 'shade'],
  ['Just One', 'goat', 'land', 'words', 3, 12, 20, 'Підказка на одне слово, однакові зникають', '#b7a4d8', '#281842', 'shade'],
  ['Codenames', 'hares', 'land', 'words', 4, 16, 20, 'Одна підказка на кілька слів', '#c7d5dc', '#14212f', 'shade'],
  ['17%', 'duck', 'water', 'words', 3, 10, 25, 'Вигадайте, що означає рідкісне слово', '#45b5b1', '#0a2a38', 'shade'],
  ['Брехалище', 'hound', 'land', 'quiz', 3, 10, 25, 'Збрешіть так, щоб вам повірили', '#a94726', '#33100a', 'paper'],
];

const MADE_UP: Row[] = [
  ['Крокодил', 'crocodile', 'water', 'moves', 4, 20, 20, 'Покажіть слово без жодного звуку', '#4d8f3c', '#13300c', 'paper'],
  ['Контакт', 'owl', 'tree', 'words', 3, 15, 25, 'Відгадайте слово за першими літерами', '#4a3a74', '#1a1233', 'paper'],
  ['Вгадай мелодію', 'frog', 'water', 'quiz', 2, 20, 15, 'Наспівайте без слів, хай упізнають', '#8cc6a4', '#123627', 'shade'],
  ['П’ять секунд', 'hare', 'land', 'moves', 2, 12, 10, 'Три відповіді, поки біжить заєць', '#3f66a0', '#0f2446', 'paper'],
  ['Правда чи дія', 'turtle', 'land', 'talk', 3, 20, 30, 'У панцир сховатися не вийде', '#5f7424', '#1d2607', 'paper'],
  ['Слово на літеру', 'snail', 'tree', 'words', 2, 12, 10, 'Хто згадав останнім, той вибув', '#d99161', '#3d1a0a', 'shade'],
  ['Хто я?', 'hedgehog', 'hole', 'quiz', 2, 12, 20, 'Ваше ім’я бачать усі, крім вас', '#cdb67e', '#33270b', 'shade'],
  ['Детектив', 'fox', 'land', 'roles', 4, 12, 30, 'З трьох свідків правду каже один', '#d56f35', '#2f1106', 'shade'],
  ['Найгірша порада', 'bear', 'land', 'talk', 3, 12, 20, 'Ведмежа послуга на будь-яку біду', '#6a4a36', '#26160c', 'paper'],
  ['Пантоміма наосліп', 'mole', 'hole', 'moves', 4, 16, 15, 'Показує один, а бачить не кожен', '#5d3a55', '#22101e', 'paper'],
  ['Скарбничка', 'squirrel', 'tree', 'cards', 2, 8, 20, 'Збирайте далі або сховайте своє', '#efc49c', '#43210d', 'shade'],
  ['Фанти', 'goose', 'land', 'moves', 4, 30, 30, 'Витягнули — виконуйте', '#b84a66', '#420f20', 'paper'],
  ['Дві правди і брехня', 'cat', 'land', 'talk', 3, 20, 15, 'Дві історії справжні, а третя з мішка', '#8e3b8a', '#340f33', 'paper'],
  ['Міста', 'stork', 'sky', 'quiz', 2, 20, 15, 'Наступне місто — з останньої літери', '#8fc0df', '#10314a', 'shade'],
  ['Кубики', 'mouse', 'hole', 'cards', 2, 10, 15, 'Кидайте ще або заберіть, що є', '#a9b3b8', '#20292e', 'shade'],
  ['Шепіт', 'bat', 'tree', 'words', 5, 20, 10, 'Слово обходить стіл догори дриґом', '#2c2f62', '#0d0f2b', 'paper'],
  ['Мовчанка', 'fish', 'water', 'moves', 3, 12, 10, 'Хто заговорив, той програв', '#12708c', '#042a38', 'paper'],
  ['Енциклопедія', 'whale', 'water', 'quiz', 2, 16, 35, 'Питання, на яких тримається світ', '#164a68', '#05202f', 'paper'],
  ['Аукціон', 'dachshund', 'land', 'cards', 3, 10, 30, 'Ставте більше, ніж маєте', '#cfd3a6', '#2c300f', 'shade'],
  ['Суд', 'wolf', 'land', 'roles', 6, 16, 40, 'Захистіть вовка перед вівцями', '#57606b', '#171c22', 'paper'],
];

const MORE = ['Дуель', 'Асоціації', 'Рима', 'Хто зайвий', 'Що в мішку', 'Тіні', 'Заборонене слово', 'Естафета', 'Анекдот', 'Прислів’я', 'Кадр', 'Казка по колу', 'Сім слів', 'Луна', 'Погляд', 'Ставка', 'Пара', 'Вузол', 'Шифр', 'Кошик', 'Сусіди', 'Наголос', 'Переклад', 'Знавці', 'Портрет', 'Меню', 'Погода', 'Ярмарок', 'Новини', 'Дзеркало'];

const DARK = ['frog', 'hedgehog', 'fox', 'squirrel', 'stork', 'mouse', 'dachshund'];

const game = ([name, beast, home, kind, from, to, min, line, ground, shade, ink]: Row, k: number, real?: boolean): Game => ({
  id: `${real ? 'r' : 'm'}${k}`, name, beast, home, kind, players: [from, to], min, line, ground, shade, ink, real, dark: !real && DARK.includes(beast),
});

const THIRTY = [...REAL.map((r, k) => game(r, k, true)), ...MADE_UP.map((r, k) => game(r, k))];

/** Thirty more: another name and another colour on the same animals. */
const SIXTY = [
  ...THIRTY,
  ...MORE.map((name, k): Game => {
    const beast = THIRTY[(k * 7 + 3) % 30]!;
    const paint = THIRTY[(k * 11 + 8) % 30]!;
    return { ...beast, id: `x${k}`, name, real: false, ground: paint.ground, shade: paint.shade, ink: paint.ink, dark: paint.ink === 'shade' && !!paint.dark, min: 10 + ((k * 7) % 8) * 5 };
  }),
];

export type Count = 10 | 30 | 60;
export const gamesOf = (n: Count): Game[] => (n === 10 ? THIRTY.slice(0, 10) : n === 30 ? THIRTY : SIXTY);

/** What this phone has played, the last first: the menus that remember use it. */
export const PLAYED = ['r0', 'r3', 'r9', 'r4', 'r1'];

export const people = ([a, b]: readonly [number, number]) => `${a}–\u2060${b}`;
