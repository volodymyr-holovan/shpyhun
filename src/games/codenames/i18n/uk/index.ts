/**
 * Ukrainian UI text of «Codenames» (namespace `codenames`). Concept: docs/concepts/20-codenames.md. What is
 * said about a team is a whole sentence for each of the two: their names bend in every language.
 */
import { shell } from './shell';

export const codenames = {
  ...shell,

  /** A word of the board in a line of text. */
  quoted: '«{word}»',

  side: { blue: 'Сині', red: 'Червоні' },
  /** Where the game is: after «Незавершена гра.». */
  turn: { blue: 'Хід синіх', red: 'Хід червоних' },
  /** Screen reader: the two hares with their numbers. */
  score: 'Синім лишилося {blue}, червоним {red}',

  home: {
    rules: 'Правила',
  },

  setup: {
    title: 'Нова гра',
    /** {value}: underlined; opens a sheet. */
    sayFirst: 'Починають {value}',
    first: { any: 'ті, кому випаде', blue: 'сині', red: 'червоні' },
    firstTitle: 'Хто починає',
    firstHint: 'У тих, хто починає, на одне слово більше.',
    sayTime: 'На хід є {value}',
    noTime: 'скільки завгодно часу',
    timeTitle: 'Час на хід',
    timeOff: 'Без годинника',
    timeHint: 'Капітанові, а потім стільки ж команді. Коли час вийде, застосунок лише посигналить.',
    note: 'Поділіться на дві команди, у кожній по капітану.',
    start: 'Почати',
    done: 'Готово',
  },

  cover: {
    blue: 'Капітан синіх',
    red: 'Капітан червоних',
    hint: 'Решта не дивиться: тут ключ.',
    open: 'Відкрити ключ',
    again: 'Ще раз відкрити ключ',
  },

  key: {
    /** Over the key. */
    say: 'Скажіть одне слово й число.',
    /** Beside the stepper. */
    count: 'На скільки слів',
    pass: 'Передати команді',
    /** tn() */
    sub: { one: 'підказка на {n} слово', few: 'підказка на {n} слова', many: 'підказка на {n} слів', other: 'підказка на {n} слова' },
    subZero: 'спроб скільки завгодно',
    back: 'Сховати ключ',
  },

  board: {
    /** What the captain has said aloud. tn() */
    count: { one: 'Підказка на {n} слово', few: 'Підказка на {n} слова', many: 'Підказка на {n} слів', other: 'Підказка на {n} слова' },
    zero: 'Підказка на нуль',
    tries: { one: 'ще {n} спроба', few: 'ще {n} спроби', many: 'ще {n} спроб', other: 'ще {n} спроби' },
    endless: 'спроб без ліку',
    /** Beside the clue: how many times the key was opened again in this turn. */
    looks: 'ключ ще раз: {n}',
    open: 'Відкрити',
    pick: 'Торкніться слова',
    stop: 'Досить',
    timeUp: 'Час вийшов',
  },

  /** What the word opened last was; {word} is in quotes already. */
  was: {
    blue: '{word}: слово синіх',
    red: '{word}: слово червоних',
    nobody: '{word}: нічиє',
    black: '{word}: чорне слово',
  },
  next: { blue: 'Далі капітан синіх', red: 'Далі капітан червоних' },

  end: {
    blue: 'Виграли сині',
    red: 'Виграли червоні',
    /** Why: all of a side's words, or the black one. */
    all: { blue: 'Усі слова синіх відкрито.', red: 'Усі слова червоних відкрито.' },
    black: { blue: 'Сині відкрили чорне слово.', red: 'Червоні відкрили чорне слово.' },
    /** The game was ended before that; level, the side that began has opened one word more. */
    less: { blue: 'Сині були попереду.', red: 'Червоні були попереду.' },
    again: 'Ще раз',
    setup: 'Як граємо',
  },

  /** Screen reader: a word of the board. */
  card: {
    blue: '{word}, синіх',
    red: '{word}, червоних',
    nobody: '{word}, нічиє',
    black: '{word}, чорне',
    opened: '{card}, відкрите',
    /** {names}: who points at it. */
    pointed: '{card}. Показують: {names}',
  },

  menu: {
    title: 'Меню гри',
    peek: 'Показати ключ ще раз',
    fresh: 'Нові слова',
    freshTitle: 'Роздати нові слова?',
    freshBody: 'Ця гра закінчиться, почнуть інші.',
  },

  online: {
    /** A member without a typed name, by join order. */
    player: 'Гравець {n}',
    shareText: 'Код кімнати «Codenames»: {code}',
    needPlayers: 'Потрібно від {min} до {max} гравців на зв’язку.',
    needTwo: 'У кожній команді має бути хоча б двоє.',
    start: 'Почати',
    captain: 'капітан',
    empty: 'Поки нікого',
    /** The sheet of a player. */
    me: 'Я в грі',
    lead: 'Бути капітаном',
    makeLead: 'Зробити капітаном',
    to: { blue: 'Перейти до синіх', red: 'Перейти до червоних' },
    move: { blue: 'Перевести до синіх', red: 'Перевести до червоних' },
    rename: 'Змінити ім’я',
    mix: 'Перемішати гравців',
    /** The captain's cover. */
    coverHint: 'Тут ключ. Не показуй екран нікому.',
    /** The captain's own turn. */
    yours: 'Придумай слово на кілька своїх.',
    give: 'Дати підказку',
    clueTitle: 'Підказка',
    ask: 'Одне слово',
    onBoard: 'Це слово лежить на дошці.',
    /** Said on every phone of a team for as long as the game goes on; {name}: the captain. */
    mine: { blue: 'Ти за синіх', red: 'Ти за червоних' },
    mineLed: { blue: 'Ти за синіх, капітан {name}', red: 'Ти за червоних, капітан {name}' },
    /** Whose turn it is, for a phone that belongs to a team. */
    turnOwn: 'Ваш хід',
    turnTheirs: 'Хід суперників',
    thinksOwn: 'Твій капітан думає',
    thinksTheirs: 'Капітан суперників думає',
    waitOwn: 'Твоя команда відкриває',
    waitTheirs: 'Відкривають суперники',
    /** While the captain of a side thinks (on a phone without a team). */
    thinks: { blue: 'Капітан синіх думає', red: 'Капітан червоних думає' },
    /** Instead of the buttons, on the phones whose turn it is not. */
    wait: { blue: 'Відкривають сині', red: 'Відкривають червоні' },
    clues: 'Усі підказки',
    noCaptain: 'Команда лишилася без гравців. Адмін може закінчити гру.',
    skip: 'Передати хід іншим',
    finish: 'Закінчити гру',
    finishTitle: 'Закінчити гру?',
    finishBody: 'Усі повернуться до кімнати, слова пропадуть.',
    toLobby: 'До кімнати',
  },

  rules: {
    title: 'Правила',
    sections: {
      gist: { h: 'Суть', p: 'На дошці двадцять п’ять слів. Дев’ять належать команді, що починає, вісім іншій, сім нічиї, одне чорне. Чиє яке слово, знають лише два капітани. Виграє команда, чиї слова відкрито першими.' },
      clue: { h: 'Підказка', p: 'Капітан каже одне слово й число: скільки слів на дошці з ним пов’язані. Наприклад, «звір, 3». Слово з дошки та спільнокореневі не годяться. Більше капітан не говорить, не киває й не зітхає.' },
      open: { h: 'Команда', p: 'Радьтеся вголос і відкривайте слова по одному: перший дотик показує слово, кнопка відкриває. Своє слово дає право відкрити ще одне, усього на одне більше, ніж назвав капітан. Одне слово треба відкрити обов’язково.' },
      wrong: { h: 'Помилка', p: 'Нічиє слово закінчує хід. Слово суперників теж, і воно рахується їм. Чорне слово одразу програє гру.' },
      zero: { h: 'Нуль', p: 'Число нуль означає «жодне наше слово з цим не пов’язане». Тоді відкривати можна скільки завгодно.' },
      phone: { h: 'На одному телефоні', p: 'Капітани беруть телефон по черзі: дивляться ключ, кажуть підказку, вибирають число й віддають телефон своїй команді.' },
      online: { h: 'З різних телефонів', p: 'У капітана ключ на своєму екрані всю гру, дошка в кожного своя. Видно, хто на яке слово показує, а відкрити може будь-хто з команди.' },
    },
  },
};
