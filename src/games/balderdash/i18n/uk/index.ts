/** Ukrainian UI text of «Balderdash» (namespace `balderdash`). Concept: docs/concepts/21-balderdash.md. */
import { shell } from './shell';

export const balderdash = {
  ...shell,

  /** Where the game is: in the band, and after «Незавершена гра.». */
  count: 'Слово {n}\u00a0із\u00a0{total}',
  points: { one: '{n} бал', few: '{n} бали', many: '{n} балів', other: '{n} бала' },
  /** What a word has brought, beside a name. */
  plus: '+{n}',

  home: {
    rules: 'Правила',
  },

  setup: {
    title: 'Нова гра',
    /** {value}: «3 слова», underlined; opens a sheet. */
    sayTotal: 'Граємо {value}',
    words: { one: '{n} слово', few: '{n} слова', many: '{n} слів', other: '{n} слова' },
    totalTitle: 'Скільки слів',
    totalHint: 'На кожне слово кожен вигадує по значенню.',
    start: 'Почати',
    done: 'Готово',
  },

  word: {
    /** Under the word. */
    ask: 'Хтось знає, що це? Беріть інше.',
    swap: 'Інше слово',
    swapped: 'Ось інше слово.',
    start: 'Вигадуємо',
  },

  write: {
    open: 'Писати',
    again: 'Продовжити',
    /** On the cover. */
    hint: 'Решта не дивиться.',
    /** In the empty field. */
    field: 'Що це таке?',
    pass: 'Передати',
    passSub: 'далі {name}',
    passAria: 'Сховати й передати. Далі {name}',
    lastSub: 'далі читаємо разом',
  },

  read: {
    title: 'Читаємо вголос',
    vote: 'Голосуємо',
  },

  vote: {
    /** {name} of the one who is asked. */
    title: 'За що {name}?',
    all: 'Усі відповіли',
    back: 'Назад',
    open: 'Відкриваємо',
    /** Screen reader: a meaning in the list. */
    line: '{n}. {text}',
  },

  open: {
    /** Who voted for it: the answer to «За що Оля?». */
    believed: 'За це: {names}',
    whose: 'Хто це вигадав?',
    /** {names}: one author or two. */
    by: '{names}',
    /** The meaning of another word. */
    other: 'Це слово «{word}»',
    real: 'Насправді',
    nobody: 'За це ніхто',
    rest: 'Нікого не переконали',
    next: 'Далі',
    score: 'До балів',
  },

  score: {
    title: 'Бали',
    next: 'Наступне слово',
    /** Screen reader: a line of the table. */
    line: '{name}: {points}, за це слово {plus}',
  },

  end: {
    winner: 'Перемагає {name}',
    draw: 'Нічия: {names}',
    again: 'Ще раз',
    people: 'Хто грає',
    setup: 'Як граємо',
  },

  menu: {
    title: 'Меню гри',
    swapTitle: 'Взяти інше слово?',
    swapBody: 'Написані значення зникнуть.',
    skip: 'Пропустити чергу',
    finish: 'Закінчити гру',
    /** After a change of players. */
    restart: 'Почати нову гру',
  },

  online: {
    /** A member without a typed name, by join order. */
    player: 'Гравець {n}',
    shareText: 'Код кімнати «Balderdash»: {code}',
    needPlayers: 'Потрібно від {min} до {max} гравців на зв’язку.',
    start: 'Почати',
    /** On the cover, under the word. */
    cover: 'Вигадай, що це означає.',
    know: 'Знаю це слово',
    give: 'Готово',
    ready: 'Готово {n} із {total}',
    go: 'Не чекати решти',
    which: 'Яке справжнє?',
    pick: 'Виберіть значення',
    /** Over the button with the number of the chosen one. */
    choose: 'Голосую за {n}',
    /** Beside one's own meaning. */
    mine: 'твоє',
    chosen: 'Твій вибір: {n}',
    finishTitle: 'Закінчити гру?',
    finishBody: 'Подивимося бали. Дограти решту слів не вийде.',
    toLobby: 'До кімнати',
    toLobbyTitle: 'Закінчити гру?',
    toLobbyBody: 'Слова й бали зникнуть, а всі залишаться в кімнаті.',
  },

  rules: {
    title: 'Правила',
    sections: {
      gist: {
        h: 'Про що гра',
        p: 'Усі бачать рідкісне слово, якого ніхто не знає. Кожен вигадує йому значення, а одне значення справжнє, зі словника. Який із варіантів правда?',
      },
      write: {
        h: 'Вигадати',
        p: 'Пишіть коротко, так, як пояснив би словник. Якщо хтось знає слово, візьміть інше.',
      },
      vote: {
        h: 'Голосувати',
        p: 'Прочитайте всі значення вголос. На рахунок «три» кожен показує пальцями свій номер, а хтось один вносить відповіді.',
      },
      points: {
        h: 'Бали',
        p: 'За справжнє значення: 2 бали. За кожного, хто повірив у твоє: 1 бал. Голос за власну вигадку нічого не дає.',
      },
      few: {
        h: 'Коли вас мало',
        p: 'На столі завжди щонайменше п’ять значень. Якщо гравців троє, застосунок додає справжні значення інших слів.',
      },
      online: {
        h: 'З кількох пристроїв',
        p: 'Усі пишуть і голосують водночас, кожен на своєму. Своє значення позначене, за нього голосувати не можна.',
      },
    },
  },
};
