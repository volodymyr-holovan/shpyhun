/** Ukrainian UI text of «Брехалище» (namespace `fibs`). Concept: docs/concepts/22-fibs.md. */
import { shell } from './shell.ts';

export const fibs = {
  ...shell,

  /** Where the game is: in the band, and after «Незавершена гра.». */
  count: 'Факт {n}\u00a0із\u00a0{total}',
  /** Screen reader: the empty place in a fact. */
  gap: 'пропуск',

  cats: {
    animals: 'Тварини',
    nature: 'Природа',
    space: 'Космос',
    science: 'Наука',
    medicine: 'Медицина',
    people: 'Люди',
    politics: 'Політика',
    history: 'Історія',
    places: 'Країни й міста',
    laws: 'Закони',
    money: 'Гроші',
    inventions: 'Винаходи',
    internet: 'Інтернет',
    sport: 'Спорт',
    videogames: 'Відеоігри',
    cinema: 'Кіно й серіали',
    music: 'Музика',
    art: 'Мистецтво',
    books: 'Книжки й слова',
    food: 'Їжа й напої',
    fashion: 'Мода й краса',
    customs: 'Звичаї',
    records: 'Рекорди',
    crooks: 'Шахраї',
    transport: 'Транспорт',
    ukraine: 'Україна',
  },

  home: {
    rules: 'Правила',
  },

  setup: {
    title: 'Нова гра',
    /** {value}: «двічі», underlined; opens a sheet. */
    sayCircles: 'Кожен обирає категорію {value}',
    once: 'раз',
    twice: 'двічі',
    thrice: 'тричі',
    circlesTitle: 'Скільки разів обирає кожен',
    circlesHint: 'Скільки виборів, стільки й фактів. Для вас це {facts}.',
    facts: { one: '{n} факт', few: '{n} факти', many: '{n} фактів', other: '{n} факту' },
    start: 'Почати',
    done: 'Готово',
  },

  pick: {
    /** {name} of the one whose turn it is. */
    title: 'Обирає {name}',
    other: 'Інші категорії',
    failed: 'Не вдалося завантажити факти. Перевірте інтернет.',
  },

  fact: {
    /** Under the fact. */
    ask: 'Хтось знає відповідь? Беріть інший.',
    swap: 'Інший факт',
    swapped: 'Ось інший факт.',
    start: 'Брешемо',
  },

  write: {
    /** In the empty field. */
    field: 'Твоя брехня',
    /** What was made up is the answer itself, or nearly. */
    close: 'Це майже правда. Вигадай інше.',
  },

  open: {
    /** A lie of the app's own. */
    app: 'Це підкинула гра',
    real: 'Правда',
  },

  score: {
    next: 'Далі',
  },

  menu: {
    swapTitle: 'Взяти інший факт?',
    swapBody: 'Написана брехня зникне.',
  },

  online: {
    /** A member without a typed name, by join order. */
    player: 'Гравець {n}',
    shareText: 'Код кімнати «Брехалища»: {code}',
    /** On the cover, under the fact. */
    cover: 'Що\u00a0там?',
    coverHint: 'Збреши так, щоб повірили.',
    know: 'Знаю відповідь',
    choosing: '{name} обирає категорію',
    /** On the phone of whoever chooses. */
    yours: 'Обери категорію',
    /** The admin's, while somebody else thinks. */
    chooseMyself: 'Оберу я',
    which: 'Де правда?',
    pick: 'Виберіть варіант',
    finishBody: 'Подивимося бали. Дограти решту фактів не вийде.',
    toLobbyBody: 'Факти й бали зникнуть, а всі залишаться в кімнаті.',
  },

  rules: {
    title: 'Правила',
    sections: {
      gist: {
        h: 'Про що гра',
        p: 'Усі бачать справжній факт, у який важко повірити, але в ньому бракує слова. Кожен вигадує свою брехню, і серед неї ховається правда. Де вона?',
      },
      pick: {
        h: 'Обрати категорію',
        p: 'Гравці обирають по черзі: тварини, політика, медицина, кіно та інше. Якщо хтось знає відповідь, візьміть інший факт.',
      },
      write: {
        h: 'Збрехати',
        p: 'Пишіть коротко й так, щоб слово стало в речення. Якщо ненароком вгадаєте правду, гра попросить іншу брехню.',
      },
      vote: {
        h: 'Голосувати',
        p: 'Прочитайте всі варіанти вголос. На рахунок «три» кожен показує пальцями свій номер, а хтось один вносить відповіді.',
      },
      points: {
        h: 'Бали',
        p: 'За знайдену правду: 2 бали. За кожного, хто повірив у твою брехню: 1 бал. Голос за власну брехню нічого не дає.',
      },
      few: {
        h: 'Коли вас мало',
        p: 'На столі завжди щонайменше п’ять варіантів. Якщо гравців троє або хтось нічого не написав, гра підкидає власну брехню.',
      },
      online: {
        h: 'З кількох пристроїв',
        p: 'Усі пишуть і голосують водночас, кожен на своєму. Свій варіант позначений, за нього голосувати не можна.',
      },
    },
  },
};
