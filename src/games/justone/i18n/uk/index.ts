/** Ukrainian UI text of «Just One» (namespace `justone`). Concept: docs/concepts/19-just-one.md. */
import { shell } from './shell';

export const justone = {
  ...shell,

  /** Where the game is: in the band, and after «Незавершена гра.». */
  count: 'Слово {n}\u00a0із\u00a0{total}',

  home: {
    rules: 'Правила',
  },

  setup: {
    title: 'Нова гра',
    /** {value}: «13 слів», underlined; opens a sheet. */
    sayTotal: 'Вгадуємо {value}',
    words: { one: '{n} слово', few: '{n} слова', many: '{n} слів', other: '{n} слова' },
    totalTitle: 'Скільки слів',
    totalHint: 'Кожне наступне слово вгадує інший гравець.',
    start: 'Почати',
    done: 'Готово',
  },

  write: {
    open: 'Побачити слово',
    again: 'Продовжити',
    /** On the cover: who must not see the word. */
    hint: 'Слово вгадує {name}. Решта — не дивіться.',
    /** In the empty field. */
    ask: 'Підказка одним словом',
    askSecond: 'Ще одна, інша',
    /** Under the word, small: who the hint is for. */
    forWhom: 'Вгадує {name}',
    swap: 'Інше слово',
    swapped: 'Ось інше слово.',
    pass: 'Передати',
    passSub: 'далі {name}',
    passAria: 'Сховати й передати. Далі {name}',
    lastSub: 'вгадує {name}',
  },

  check: {
    /** The cover before the hints: a name in its place. */
    all: 'Усі разом',
    hint: '{name} вгадує, тож не дивиться.',
    open: 'Відкрити підказки',
    title: 'Схожі вибули',
    titleNone: 'Збігів немає',
    /** How a tap works. */
    how: 'Торкніться зайвої, щоб прибрати.',
    out: '{text}: вибула',
    show: 'Сховати слово',
    showSub: 'вгадує {name}',
    showAria: 'Сховати слово й показати підказки. Вгадує {name}',
  },

  guess: {
    title: 'Вгадує {name}',
    /** How many hints went out: tn(). */
    out: { one: 'Вибула {n} підказка', few: 'Вибули {n} підказки', many: 'Вибуло {n} підказок', other: 'Вибуло {n} підказки' },
    nothing: 'Усі підказки вибули',
    pass: 'Пасую',
    open: 'Показати слово',
  },

  answer: {
    was: 'Це було слово',
    won: 'Вгадано',
    wrong: 'Не вгадано',
    /** What a verdict costs. */
    passed: 'Пас: слово втрачено',
    lost: 'Помилка: втрачено й наступне слово',
    next: 'Далі',
  },

  end: {
    /** Large; {won} and {total} are numbers. */
    score: '{won}\u00a0із\u00a0{total}',
    title: 'Вгадано',
    again: 'Ще раз',
    people: 'Хто грає',
    setup: 'Як граємо',
    /** In the list of all words: one that went with a mistake before it. */
    gone: 'Слово втрачено',
    /** Screen reader: the bridge. */
    bridge: 'Вгадано {won}, втрачено {lost}, попереду {left}',
  },

  menu: {
    title: 'Меню гри',
    swap: 'Інше слово для всіх',
    skip: 'Без моєї підказки',
    undo: 'Виправити попереднє слово',
    finish: 'Закінчити гру',
    /** After a change of players. */
    restart: 'Почати нову гру',
  },

  online: {
    /** A member without a typed name, by join order. */
    player: 'Гравець {n}',
    shareText: 'Код кімнати «Just One»: {code}',
    needPlayers: 'Потрібно від {min} до {max} гравців на зв’язку.',
    start: 'Почати',
    /** The cover of a writer. */
    cover: 'Пиши підказку',
    /** For the one who guesses, while the others write. */
    youGuess: 'Вгадувати тобі',
    youWait: 'Зачекай, поки всі напишуть підказки.',
    checking: 'Прибирають однакові підказки.',
    ready: 'Готово {n} із {total}',
    go: 'Не чекати решти',
    /** The writers have looked at the hints. */
    show: 'Готово, вгадує {name}',
    /** Over the hints, for the one who guesses. */
    sayIt: 'Скажи відгадку вголос',
    finish: 'Готово',
    swapTitle: 'Дати інше слово?',
    swapBody: 'Написані підказки зникнуть.',
    skipGuesser: 'Нехай вгадує інший',
    finishTitle: 'Закінчити гру?',
    finishBody: 'Подивимося рахунок. Дограти решту слів не вийде.',
    toLobby: 'До кімнати',
    toLobbyTitle: 'Закінчити гру?',
    toLobbyBody: 'Слова й рахунок зникнуть, а всі залишаться в кімнаті.',
  },

  rules: {
    title: 'Правила',
    sections: {
      gist: {
        h: 'Про що гра',
        p: 'Усі, крім одного, знають слово. Кожен пише до нього підказку, а той один має вгадати. Граємо разом: усі проти колоди слів.',
      },
      hint: {
        h: 'Підказка',
        p: 'Одне слово. Не можна писати саме загадане слово, спільнокореневе до нього або його переклад.',
      },
      alike: {
        h: 'Однакові вибувають',
        p: 'Перед показом підказки порівнюють. Однакові слова та їхні форми, як-от «зірка» й «зірки», вибувають усі. Тож пишіть таке, що не спаде на думку сусідові.',
      },
      check: {
        h: 'Збіги',
        p: 'Застосунок сам прибирає однакові підказки, і телефон одразу йде до того, хто вгадує. У кімнаті автори спершу переглядають усі підказки й вирішують самі: торкніться підказки, щоб прибрати її або повернути.',
      },
      guess: {
        h: 'Відгадка',
        p: 'Одна спроба, вголос. Вгадано: слово ваше. Пас: слово втрачено. Помилка: втрачено це слово й наступне.',
      },
      three: {
        h: 'Коли вас троє',
        p: 'Кожен пише дві підказки, бо з двох мало що вгадаєш.',
      },
      online: {
        h: 'З кількох пристроїв',
        p: 'Усі пишуть водночас, кожен на своєму. Підказки перевіряєте разом, а той, хто вгадує, бачить лише те, що лишилося.',
      },
    },
  },
};
