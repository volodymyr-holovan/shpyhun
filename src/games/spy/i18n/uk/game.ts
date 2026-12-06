/** Ukrainian UI text: spy.game. */
export const game = {
  /** Shown when the game screen is opened with no game in progress. */
  ended: 'Гру завершено.',
  toHome: 'На головну',
  menu: 'Меню гри',
  done: 'Готово',

  /** Leave dialog (back button or the ⋯ menu during the deal or the round). */
  leave: {
    dealTitle: 'Перервати роздачу?',
    roundTitle: 'Перервати раунд?',
    dealText: 'Якщо хтось побачив чужу роль — перероздайте: буде нова локація й нові шпигуни.',
    roundText: 'Перероздати — нова локація й нові шпигуни з тими самими налаштуваннями.',
    continue: 'Продовжити гру',
    redeal: 'Перероздати ролі',
    quit: 'Вийти з гри',
    redealt: 'Ролі перероздано. Починаємо з першого гравця.',
    redealFailed: 'Не вдалося перероздати.',
  },

  /** Passing the phone round: one card per player. */
  deal: {
    countLabel: 'Гравець {index} із {total}',
    /** The counter in the top band. */
    count: '{index} з {total}',
    leadFirst: 'Почнімо з тебе',
    leadNext: 'Тепер черга',
    hintOthers: 'Решта — не дивіться.',
    /** The card was seen, then hidden (app left, back button, a minute untouched, reload). */
    leadHidden: 'Роль сховано',
    hintHidden: 'Ще один погляд побачать усі.',
    /** Tap strip in the hidden state: look again (counted publicly). */
    again: 'Глянути ще раз',
    /** The pass button: big word + the next player (no dative: names don't decline reliably). */
    passWord: 'Передати',
    passSub: 'далі: {name}',
    passAria: 'Сховати роль і передати. Далі: {name}',
    /** The last player's button: the phone goes on the table next. */
    hideWord: 'Сховати',
    hideSub: 'усі ролі роздано',
    hideAria: 'Сховати роль. Усі ролі роздано',
    /** One-off note for players who knew 1.1 (the role used to hide on release). */
    news: 'Нове: роль лишається, доки не натиснеш «Передати».',
  },

  /** Everyone has seen their card; the phone goes on the table. */
  ready: {
    title: 'Покладіть телефон посеред столу',
    leadWords: 'Кожен по черзі каже одне слово про локацію. Шпигун — теж, і йому доведеться імпровізувати.',
    leadQuestions: 'Ставте одне одному питання про локацію. Відповідайте так, щоб свої зрозуміли, а шпигун — ні.',
    startWithTimer: 'Почати раунд і таймер',
    start: 'Почати раунд',
  },

  round: {
    modeWords: 'Асоціації',
    modeQuestions: 'Питання',
    /** Spy count in words up to four; larger counts use core.units.spy ("5 шпигунів"). */
    spies1: 'Один шпигун',
    spies2: 'Два шпигуни',
    spies3: 'Три шпигуни',
    spies4: 'Чотири шпигуни',
    /** Followed by the starting player's name (in <strong>). */
    starterWords: 'Починає',
    starterQuestions: 'Перше питання ставить',
    /** One line under the starter: the rest was said on the «put the phone down» screen. */
    ruleWords: 'Далі — по колу, як ішов телефон.',
    ruleQuestions: 'Не можна питати того, хто щойно питав вас.',
    timeUpLabel: 'Час вийшов',
    timeUpTitle: 'Хто брехав?',
    timeUpNote: 'Обговоріть і проголосуйте — підніміть руки.',
    timerLabel: 'До кінця раунду',
    paused: 'Пауза',
    pause: 'Пауза',
    resume: 'Продовжити',
    addMinute: '1 хв',
    addMinuteAria: 'Додати хвилину',
    noTimerLabel: 'Без таймера',
    noTimer: 'Голосуйте, коли будете готові.',
    /** Audit lines: {list} is auditItem entries joined with auditSeparator. */
    auditOpens: 'Під час роздачі відкривали кілька разів: {list}',
    auditChecks: 'Перевіряли роль: {list}',
    auditItem: '{name} ×{count}',
    auditSeparator: ', ',
    locations: 'Локації',
    myRole: 'Моя роль',
    finish: 'Завершити й розкрити',
    finishAsk: 'Завершити раунд і показати шпигуна?',
    finishCancel: 'Грати далі',
    finishConfirm: 'Показати',
    locationsTitle: 'Локації · {count}',
    searchLocation: 'Пошук локації',
    nothingFound: 'Нічого не знайшлося.',
    recheckTitle: 'Чия роль?',
    recheckNote: 'Кожна перевірка видна всім на екрані раунду.',
    recheckLead: 'Перевірка ролі',
    recheckHint: 'Дивиться лише {name}. Решта — відверніться.',
  },

  reveal: {
    classified: 'Розсекречено',
    /** The folder's tab on the reveal. */
    closed: 'Справу закрито',
    location: 'Локація',
    spy: 'Шпигун',
    spies: 'Шпигуни',
    again: 'Ще раунд',
    againFailed: 'Не вдалося почати новий раунд.',
    setup: 'Налаштувати гру',
  },

  /** The role card (a folder) and its open button. */
  card: {
    secret: 'Цілком таємно',
    forYou: '{name} — лише тобі',
    hintSpy: 'Слухай уважно, не видай себе — і вгадай локацію.',
    hintCivilian: 'Говори натяками: свої зрозуміють, шпигун — ні.',
    /** Field labels above the role word. */
    labelLocation: 'Локація',
    labelRole: 'Твоя роль',
    /** The cover's primary action (a tap). */
    open: 'Відкрити роль',
    /** «Моя роль» re-check: the open card's button (a second tap hides it too). */
    hide: 'Сховати',
  },
};
