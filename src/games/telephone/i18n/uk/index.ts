/** Ukrainian UI text of «Зіпсований телефон» (namespace `telephone`). Concept: docs/concepts/16-broken-telephone.md. */
import { shell } from './shell';

export const telephone = {
  ...shell,

  home: {
    rules: 'Правила',
    /** Where an unfinished game stopped, after «Незавершена гра.». */
    resumeTurn: 'Хід {current}\u00a0із\u00a0{total}.',
    resumeShow: 'Лишилося подивитися, що вийшло.',
  },

  /** The setup is said: a clause to a line, {value} is underlined and opens a sheet. */
  setup: {
    title: 'Нова гра',
    /** {value}: «скільки треба» or «60 секунд». */
    sayTime: 'На хід даємо {value}',
    noLimit: 'скільки треба',
    sayNoNames: 'Граємо {value}',
    sayNoNamesValue: 'без імен',
    sayNames: 'Грають {value}',
    sayOneName: 'Грає {value}',
    listJoin: ', ',
    listMore: '{names} та ще {n}',
    /** {min}: the least the game needs. */
    tooFew: 'Позначте щонайменше {min} гравців, які грають сьогодні.',
    addNames: 'Додайте імена: для гри потрібно щонайменше {min}.',
    start: 'Почати',
    done: 'Готово',

    timeTitle: 'Скільки часу на хід',
    timeOff: 'Скільки треба',
    /** {n}: seconds, on a narrow button. */
    timeSec: '{n}\u00a0с',
    timeHint: 'Коли час вийде, далі піде те, що встигли.',
  },

  cover: {
    open: 'Відкрити',
    /** The work was begun and the cover closed over it. */
    again: 'Продовжити',
    /** Screen reader: how far the chain is. */
    chain: 'Хід {n} із {total}',
  },

  turn: {
    /** In the top band: whose turn it is, and which. */
    count: '{name}, {n}\u00a0із\u00a0{total}',
    /** On the empty sheet, until the first line. */
    hint: 'Намалюй це. Без літер і цифр',
    swap: 'Інше завдання',
    swapped: 'Ось інше завдання.',
    /** In the empty line under a drawing. */
    ask: 'Що тут намальовано?',
    undo: 'Скасувати лінію',
    /** The button shows the width of the line it draws. */
    thin: 'Тонка лінія',
    thick: 'Товста лінія',
    tools: 'Олівці',
    pens: { black: 'Чорний', red: 'Червоний', orange: 'Помаранчевий', green: 'Зелений', blue: 'Синій', brown: 'Коричневий', rubber: 'Гумка' },
    /** On the empty sheet of a room, when a drawing has not come yet. */
    coming: 'Малюнок у дорозі…',
    full: 'Аркуш уже повний',
    timeUp: 'Час вийшов',
    pass: 'Передати',
    passSub: 'далі {name}',
    passAria: 'Сховати й передати. Далі {name}',
    finish: 'Готово',
    finishSub: 'і телефон на стіл',
    /** Screen reader: a drawing. {lines}: "7 ліній". */
    sheet: 'Малюнок, {lines}',
    sheetEmpty: 'Чистий аркуш',
    lines: { one: '{n} лінія', few: '{n} лінії', many: '{n} ліній', other: '{n} лінії' },
  },

  show: {
    tableTitle: 'Усі походили',
    tableText: 'Покладіть телефон так, щоб бачили всі.',
    open: 'Показати, що вийшло',
    /** Over a slip or a drawing: whose it is. */
    task: 'Завдання',
    draws: '{name} малює',
    says: '{name} бачить',
    next: 'Далі',
    was: 'Було',
    became: 'Стало',
    nothing: 'Ніхто нічого не намалював',
    /** Screen reader: a small drawing at the end. */
    enlarge: 'Збільшити. {name} малює: {words}',
    again: 'Ще раунд',
    replay: 'Показати ще раз',
    people: 'Хто грає',
    setup: 'Як граємо',
    toHome: 'На початок',
  },

  menu: {
    title: 'Меню гри',
    ended: 'Гру завершено',
    toHome: 'На початок',
    startOver: 'Почати малюнок спочатку',
    skip: 'Пропустити чергу',
    showNow: 'Показати, що вже є',
    redo: 'Нове завдання для всіх',
    redoTitle: 'Почати спочатку?',
    redoText: 'Буде нове завдання, а все намальоване зникне.',
    redone: 'Нове завдання. Починає {name}.',
    cancel: 'Скасувати',
    people: 'Змінити гравців',
    exit: 'Вийти з гри',
  },

  online: {
    /** A member without a typed name, by join order. */
    player: 'Гравець {n}',
    shareText: 'Код кімнати «Зіпсованого телефона»: {code}',
    needPlayers: 'Потрібно від {min} до {max} гравців на зв’язку.',
    /** In the band while everybody works: which step of how many. */
    /** The strip at the top: what everybody does in a step. */
    stepDraw: 'Малюємо',
    stepSay: 'Пишемо',
    count: 'Хід {n} із {total}',
    /** On the cover: what waits under it. */
    draw: 'Малюй',
    say: 'Пиши, що бачиш',
    /** Who has given their work: «Готово 3 із 5». */
    ready: 'Готово {n} із {total}',
    go: 'Не чекати решти',
    everybody: 'Усе готово',
    together: 'Дивимося разом, на що перетворилося кожне завдання.',
    chain: 'Ланцюжок {n} із {total}',
    nextChain: 'Наступний ланцюжок',
    toLeaf: 'Закінчити показ',
    leafBack: 'Попередній ланцюжок',
    leafOn: 'Наступний ланцюжок',
    all: 'Далі кожен гортає сам',
    stopTitle: 'Закінчити раунд?',
    stopBody: 'Подивимося те, що вже є. Дограти ці ланцюжки не вийде.',
    toLobby: 'До кімнати',
    toLobbyTitle: 'Закінчити раунд?',
    toLobbyBody: 'Малюнки зникнуть, а всі залишаться в кімнаті.',
  },

  rules: {
    title: 'Правила',
    sections: {
      gist: {
        h: 'Про що гра',
        p: 'Перший отримує завдання й малює його. Наступний бачить тільки малюнок і пише, що там. Той, хто за ним, бачить тільки ці слова й малює їх. Так до останнього, а потім дивимося, на що все перетворилося.',
      },
      turn: {
        h: 'Твоя черга',
        p: 'Відкрий телефон так, щоб не бачили інші. Якщо там слова, малюй. Якщо малюнок, пиши, що бачиш. Потім тисни «Передати».',
      },
      draw: {
        h: 'Як малювати',
        p: 'Без літер і цифр, без підказок уголос. Вміти малювати не треба: що гірше, то смішніше.',
      },
      say: {
        h: 'Як писати',
        p: 'Одне речення про те, що справді бачиш. Не вгадуй, що там мало бути.',
      },
      time: {
        h: 'Час',
        p: 'Його скільки треба. Якщо хочеться жвавіше, перед грою поставте 60, 90 або 120 секунд на хід.',
      },
      show: {
        h: 'Що вийшло',
        p: 'Коли всі походили, покладіть телефон на стіл і тисніть «Далі». Переможців тут немає.',
      },
      online: {
        h: 'З кількох пристроїв',
        p: 'Усі малюють і пишуть водночас, тож ланцюжків стільки, скільки гравців. Наприкінці дивимося їх один за одним.',
      },
    },
  },
};
