/**
 * Ukrainian text of Alias (namespace `tlumach`).
 * Team names are free text, so no message makes a verb agree with one: «Хід команди» and the name
 * under it, never «{name} пояснюють». «Пояснює Оля» is fine: the present tense has no gender.
 */
import { shell } from './shell';

export const tlumach = {
  ...shell,
  home: {
    rules: 'Правила',
    /** Where an unfinished game stopped, after «Гру не завершено.». */
    resumeReady: 'Далі {name}.',
    resumeTurn: 'Хід команди «{name}» на паузі.',
    resumeLast: 'Лишилося сказати, хто вгадав останнє слово.',
    resumeLastOwn: 'Лишилося сказати, чи вгадали останнє слово.',
    resumeReview: 'Лишилося перевірити слова.',
  },
  levels: {
    easy: 'Легкі',
    normal: 'Звичайні',
    hard: 'Складні',
    easyHint: 'Їх пояснять і діти.',
    normalHint: 'Речі, місця, професії, побут.',
    hardHint: 'Почуття, риси, крилаті вислови.',
    /** Under the last level that is on: why it cannot be switched off. */
    lastOn: 'Хоч якісь слова мають лишитися.',
  },
  setup: {
    title: 'Нова гра',
    /** Under the big number. */
    teamsUnit: { one: 'команда', few: 'команди', many: 'команд', other: 'команди' },
    teamsStepper: 'команди',

    /** «Гра звичайна», «Гра в капелюх». */
    sayMode: 'Гра {value}',
    sayModeUsual: 'звичайна',
    sayModeHat: 'в капелюх',
    /** «Грають Їжаки, Комети та ще 2». */
    sayTeams: 'Грають {value}',
    listJoin: ', ',
    listMore: '{names} та ще {n}',
    /** One line per team once the players are split: «Їжаки: Оля, Тарас». */
    saySquad: '{value}: {people}',
    saySelf: 'Хто з ким, вирішуєте {value}',
    saySelfValue: 'самі',
    sayPhone: 'Хто з ким, вирішив {value}',
    sayPhoneValue: 'телефон',
    sayWords: 'Слова {value}',
    /** Keyed by the levels that are on. */
    words: {
      easy: 'легкі',
      normal: 'звичайні',
      hard: 'складні',
      easyNormal: 'легкі й звичайні',
      easyHard: 'легкі й складні',
      normalHard: 'звичайні й складні',
      all: 'будь-які',
    },
    sayTime: 'На хід {value}',
    sayTarget: 'Граємо до {value}',
    sayHat: 'У капелюсі {value}',
    hatWords: { one: '{n} слово', few: '{n} слова', many: '{n} слів', other: '{n} слова' },
    points: { one: '{n} бала', few: '{n} балів', many: '{n} балів', other: '{n} бала' },
    sayPenalty: 'Пропуск {value}',
    sayPenaltyOn: 'коштує бал',
    sayPenaltyOff: 'нічого не коштує',
    /** What happens to the word that is on screen when the time runs out. */
    sayLast: 'Останнє слово {value}',
    sayLastAll: 'вгадують усі',
    sayLastOwn: 'вгадує своя команда',
    sayLastOff: 'не розігруємо',

    modeTitle: 'Як граємо',
    modeUsual: 'Звичайна',
    modeUsualHint: 'Щоразу нові слова. Граємо до певного рахунку.',
    modeHat: 'Капелюх',
    modeHatHint: 'Ті самі слова тричі: пояснити, показати жестами, сказати одним словом.',

    teamsTitle: 'Команди',
    rename: '{name}. Змінити назву',
    renameField: 'Назва команди',
    otherNames: 'Інші назви',
    reshuffle: 'Перемішати',
    moveHint: 'Торкніться імені, і людина перейде в іншу команду.',
    move: '{name}. Перевести в іншу команду',
    split: 'Поділити',
    splitNote: 'Позначте, хто сьогодні грає, і телефон навмання поділить вас на команди.',
    tooFew: 'У кожній команді має бути хоча б двоє.',
    moreTeams: 'Для ще однієї команди бракує людей.',

    wordsTitle: 'Які слова',
    timeTitle: 'Скільки триває хід',
    targetTitle: 'До скількох граємо',
    sec: '{n} с',
    targetAuto: 'Радимо: {n}',
    hatTitle: 'Скільки слів у капелюсі',
    targetHint: 'Що більше команд, то ближча ціль.',
    penaltyTitle: 'Скільки коштує пропуск',
    penaltyOn: 'Один бал',
    penaltyOnHint: 'Але менше нуля за хід не буває.',
    penaltyOff: 'Нічого',
    penaltyOffHint: 'Важке слово можна просто пропустити.',
    lastTitle: 'Останнє слово',
    lastAll: 'Вгадують усі',
    lastAllHint: 'Час вийшов, і ще 15 секунд його вгадує весь стіл. Бал тій команді, яку почули першою.',
    lastOwn: 'Вгадує своя команда',
    lastOwnHint: 'Час вийшов, але вона має на це слово ще 15 секунд.',
    lastOff: 'Не розігруємо',
    lastOffHint: 'Вийшов час, і хід закінчено.',
    done: 'Готово',
    next: 'Поїхали',
    loading: 'Гортаємо словник…',
  },
  words: {
    failed: 'Слова не завантажилися.',
    retry: 'Спробувати ще',
  },
  ready: {
    turnOf: 'Хід команди',
    /** The name is underlined: a tap on it calls the next person of the team. */
    explains: 'Пояснює {value}',
    explainsNext: 'Пояснює {name}. Хай пояснює хтось інший',
    /** First circle: whoever takes the phone learns which team they are. */
    take: 'Беріть телефон, це ваша команда.',
    rule: 'Саме слово, спільнокореневі й переклад казати не можна. Хтось із суперників сидить поруч і стежить.',
    rotate: 'Пояснюйте по черзі.',
    goal: 'Граємо до {n}',
    reached: { one: 'Є {n} бал! Дограємо коло', few: 'Є {n} бали! Дограємо коло', many: 'Є {n} балів! Дограємо коло', other: 'Є {n} бала! Дограємо коло' },
    extra: 'Нічия! Додаткове коло',
    scores: 'Рахунок',
    soundOff: 'Звук вимкнено. Увімкнути',
    start: 'Почати хід',
    turnScreen: 'Поверніть екран до себе',
    cancelCount: 'Торкніться, щоб скасувати',
  },
  /** «Капелюх»: the same words three times (docs/concepts/11-tlumach.md §14). */
  hat: {
    /** In the band before a turn. */
    left: { one: '{stage} із {stages}. У капелюсі {n} слово', few: '{stage} із {stages}. У капелюсі {n} слова', many: '{stage} із {stages}. У капелюсі {n} слів', other: '{stage} із {stages}. У капелюсі {n} слова' },
    /** Under the team's name: what is allowed now. */
    rule1: 'Пояснюйте словами. Саме слово, спільнокореневі й переклад казати не можна. Суперники в екран не дивляться.',
    rule2: 'Ті самі слова, тепер самими жестами. Ані звуку!',
    rule3: 'Ті самі слова, тепер на кожне лише одне слово. Без жестів.',
    /** The same in short, for the rest of the stage. */
    again1: 'Пояснюйте словами.',
    again2: 'Самі жести, ані звуку.',
    again3: 'Одне слово на кожне, без жестів.',
    /** On a slip whose word goes back: the word itself is not shown. */
    back: 'у капелюх',
    /** Over the list, when the last word was guessed. */
    empty1: 'Капелюх порожній! Далі ті самі слова, але жестами.',
    empty2: 'Капелюх порожній! Далі ті самі слова, але одним словом.',
    empty3: 'Капелюх порожній!',
  },
  turn: {
    pause: 'Пауза',
    word: 'Слово: {word}',
    secondsLeft: 'Лишилося {n} с',
    ok: 'Вгадали',
    skip: 'Пропуск',
    /** Beside «Пропуск» when it costs a point. */
    minus: '−1',
    /** Announced to screen readers only. */
    over: 'Час вийшов',
    covered: 'Пауза',
    coveredNote: 'Слово сховане, час стоїть.',
    resume: 'Продовжити',
  },
  last: {
    title: 'Час! Вгадують усі',
    who: 'Хто вгадав?',
    nobody: 'Ніхто',
    /** The last word belongs to the team that is playing. */
    titleOwn: 'Час! Останнє слово',
    whoOwn: 'Встигли вгадати?',
    yes: 'Вгадали',
    no: 'Не вгадали',
  },
  review: {
    /** Total of the turn for screen readers; the figure stands next to the team's name. */
    total: 'За хід {n}',
    hint: 'Щось не так? Торкніться слова.',
    empty: 'Жодного слова за хід.',
    change: '{word}: {mark}. Змінити',
    changed: 'змінено',
    late: 'не встигли',
    nobody: 'ніхто',
    next: 'Далі {name}',
    result: 'Хто переміг?',
  },
  end: {
    win: 'Перемога!',
    score: 'Рахунок',
    /** The hat only: nothing is left to play on with. */
    tie: 'Нічия!',
    unequal: 'Коло не дограно.',
    again: 'Ще гра',
    list: 'Список слів',
    /** Back to the setup screen. */
    setup: 'Як граємо',
  },
  menu: {
    title: 'Меню гри',
    open: 'Меню гри',
    list: 'Назад до списку слів',
    people: 'Хто грає',
    /** Over the list of people in the middle of a game. */
    peopleNote: 'Рахунок лишиться. Хто прийшов, сяде в меншу команду.',
    finish: 'Завершити зараз',
    finishTitle: 'Завершити гру?',
    finishBody: 'Покажемо рахунок, який є.',
    /** From a paused turn. */
    finishBodyTurn: 'Цей хід не зарахується.',
    finishYes: 'Завершити',
    finishNo: 'Грати далі',
    exit: 'Вийти з гри',
    toMenu: 'До меню',
    leaveTitle: 'Вийти з гри?',
    leaveBody: 'Її можна буде продовжити.',
    leaveStay: 'Грати далі',
    ended: 'Гри немає',
  },
  /** A room: everybody on their own device; the word is on the phone of whoever explains. */
  online: {
    /** A member without a typed name, by join order. */
    player: 'Гравець {n}',
    shareText: 'Код кімнати Alias: {code}',
    needPlayers: 'Потрібно хоча б четверо гравців.',
    /** Clauses of the lobby. */
    sayMine: 'Ти в команді {value}',
    sayTeams: 'Грають {value}',
    teams: { one: '{n} команда', few: '{n} команди', many: '{n} команд', other: '{n} команди' },
    mine: 'Твоя команда',
    empty: 'ще нікого',
    moveTo: 'Перевести в команду «{name}»',

    /** Before a turn. */
    /** In the place of «Хід команди» and beside the name in the race, on the phones of that team. */
    turnMine: 'Хід твоєї команди',
    mineMark: 'твоя',
    youExplain: 'Пояснюєш ти',
    away: 'Пояснює {value}, але зараз офлайн',
    rule: 'Саме слово, спільнокореневі й переклад казати не можна.',
    hatRule: 'Пояснюйте словами. Саме слово, спільнокореневі й переклад казати не можна.',
    takeOver: 'Пояснюватиму я',
    /** The admin calls somebody else of the team. */
    call: 'Хай пояснює {name}',
    fromNext: 'Ти в грі з наступного ходу.',

    /** The turn on the phones of those who listen. */
    guess: 'Вгадуй уголос!',
    listen: 'Слухай, чи не звучить заборонене.',
    whoSays: 'Хто вгадав, позначить {name}.',
    whetherSays: 'Чи встигли, позначить {name}.',

    /** Under the list, on the phones that cannot correct it. */
    hint: 'Щось не так? Виправити може {name}.',
    next: 'Далі веде {name}.',

    cut: 'Закінчити хід',
    cutTitle: 'Закінчити цей хід?',
    cutBody: 'Вгадані слова зарахуються.',
    /** On the explainer's phone. */
    wasCut: 'Адмін закінчив цей хід.',
    tooLate: 'Поки не було зв’язку, гра пішла далі без цього ходу.',
    toLobby: 'До кімнати',
    toLobbyTitle: 'Закінчити гру?',
    toLobbyBody: 'Рахунок зникне, а всі залишаться в кімнаті.',
  },
  rules: {
    title: 'Правила',
    sections: {
      turn: {
        h: 'Хід',
        p: 'Одна людина бере телефон і пояснює слова своїй команді, поки йде час. Сказали слово — «Вгадали», і вже є наступне. Не виходить — «Пропуск». Щоразу пояснює інша людина.',
      },
      forbidden: {
        h: 'Чого не можна',
        p: 'Казати саме слово, спільнокореневі чи переклад іншою мовою. Показувати на предмет. Жести й звуки можна. Обмовилися — «Пропуск».',
      },
      counts: {
        h: 'Коли вгадано',
        p: 'Коли прозвучало саме це слово. Число й відмінок не важать. У вислові мають бути всі слова.',
      },
      watch: {
        h: 'Хто стежить',
        p: 'Хтось із суперників сідає поруч, дивиться в екран і зупиняє, якщо чує заборонене. Останнє слово ця людина не вгадує.',
      },
      points: {
        h: 'Бали',
        p: 'Вгадане слово дає бал, пропуск забирає, але менше нуля за хід не буває. Перед грою можна домовитися, що пропуск нічого не коштує. Після ходу всі слова бачить увесь стіл. Натиснули не те? Торкніться слова й виправте.',
      },
      last: {
        h: 'Останнє слово',
        p: 'Коли час вийшов, слово з екрана ще 15 секунд вгадують усі команди. Бал бере та, яку почули першою. Якщо разом, то ніхто. Перед грою можна вибрати інакше: лишити це слово своїй команді або не розігрувати.',
      },
      people: {
        h: 'Хто з ким',
        p: 'Сідайте як хочете або впишіть імена, і телефон поділить вас навмання. Тоді він ще й скаже, чия черга пояснювати.',
      },
      end: {
        h: 'Кінець',
        p: 'Коли хтось набрав потрібні бали, коло дограють, щоб усі мали порівну ходів. Перемагає найбільший рахунок. Нічия? Лідери грають ще коло.',
      },
      hat: {
        h: 'Капелюх',
        p: 'Можна грати інакше: слів у капелюсі небагато, зате ті самі тричі. Спершу їх пояснюють, потім показують жестами, потім кажуть одне слово на кожне. Вгадане виймають, пропущене повертається. В екран ніхто з суперників не дивиться. Перемагає найбільший рахунок.',
      },
    },
  },
};
