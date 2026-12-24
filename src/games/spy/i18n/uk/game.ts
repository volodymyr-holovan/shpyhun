/** Ukrainian UI text: spy.game. */
export const game = {
  /** Shown when the game screen is opened with no game in progress. */
  ended: 'Гру завершено',
  toHome: 'На початок',
  menu: 'Меню гри',

  /** Leave dialog (back button or the ⋯ menu during the deal or the round). */
  leave: {
    dealTitle: 'Перервати роздачу?',
    roundTitle: 'Перервати раунд?',
    dealText: 'Якщо хтось побачив чужу роль, роздайте ще раз: буде нова локація й нові шпигуни.',
    roundText: 'Нова роздача — це нова локація й нові шпигуни.',
    dealTextNear: 'Якщо хтось побачив чуже слово, роздайте ще раз: буде нова пара слів і нові шпигуни.',
    roundTextNear: 'Нова роздача — це нова пара слів і нові шпигуни.',
    continue: 'Грати далі',
    redeal: 'Роздати ще раз',
    /** Opens the list of players; dealing again follows from there. */
    people: 'Змінити гравців',
    quit: 'Вийти з гри',
    redealt: 'Роздаємо спочатку, з першого гравця.',
    redealFailed: 'Не вдалося роздати ще раз.',
  },

  /** Passing the phone round: one card per player (the rest of the words: core.deal). */
  deal: {
    /** The card was seen, then hidden (app left, back button, a minute untouched, reload). */
    hintHidden: 'Роль сховано. Якщо відкриєте ще раз, під час раунду всі побачать, що ви дивилися двічі.',
    hintHiddenNear: 'Слово сховано. Якщо відкриєте ще раз, під час раунду всі побачать, що ви дивилися двічі.',
    /** The quiet button of the hidden state: look again (counted publicly). */
    again: 'Глянути ще раз',
    passAria: 'Сховати роль і передати. Далі {name}',
    hideAria: 'Сховати роль і покласти телефон на стіл',
    passAriaNear: 'Сховати слово і передати. Далі {name}',
    hideAriaNear: 'Сховати слово і покласти телефон на стіл',
  },

  round: {
    /** Followed by the starting player's name, on its own line. */
    starterWords: 'Починає',
    starterQuestions: 'Перше запитання ставить',
    ruleWords: 'Одне слово про локацію, і далі по колу.',
    ruleNear: 'Одне слово про своє, і далі по колу.',
    ruleQuestions: 'Хто відповів, той питає далі. Того, хто щойно питав вас, питати не можна.',
    /** The clock waits for this tap. */
    startClock: 'Запустити таймер',
    clockLabel: 'Час раунду',
    timeUpTitle: 'Час вийшов',
    pause: 'Пауза',
    resume: 'Далі',
    addMinute: '+1 хв',
    addMinuteAria: 'Додати хвилину',
    /** The app was in the background for a while: the clock stands where it was left. */
    awayNote: 'Поки вас не було, час стояв.',
    awayResume: 'Продовжити з {time}',
    awayCount: 'Врахувати перерву: лишиться {time}',
    awayOver: 'Врахувати перерву: час вийшов',
    /** {list}: core.deal.audit… */
    auditOpens: 'Під час роздачі дивилися ще раз: {list}',
    auditChecks: 'Перевіряли роль: {list}',
    auditChecksNear: 'Перевіряли слово: {list}',
    auditItem: '{name} ×{count}',
    /** One look: the name alone. */
    auditOnce: '{name}',
    auditSeparator: ', ',
    locations: 'Локації',
    myRole: 'Моя роль',
    myWord: 'Моє слово',
    vote: 'Голосуємо',
    locationsTitle: 'Локації раунду',
    /** Under the title: one of these was dealt. */
    locationsNote: 'Загадано одну з них.',
    searchLocation: 'Пошук локації',
    nothingFound: 'Нічого не знайшлося.',
    recheckTitle: 'Чия роль?',
    recheckTitleNear: 'Чиє слово?',
  },

  /** The end: the two answers lie closed, anyone turns them over in any order. */
  vote: {
    title: 'Раз, два, три: хто шпигун?',
    titleMany: 'Раз, два, три: хто шпигуни?',
    /** Under the title. */
    pointAll: 'Покажіть усі разом.',
    spy: 'Шпигун',
    spies: 'Шпигуни',
    place: 'Локація',
    /** «Схоже слово»: what everybody but the spy had. */
    word: 'Слово решти',
    /** After «Шпигун»: the word the spy had. */
    withWord: 'зі словом «{word}»',
    openSpy: 'Відкрити, хто шпигун',
    openPlace: 'Відкрити локацію',
    openWord: 'Відкрити слово решти',
    /** The spy is open, the location still closed. */
    canGuess: 'Шпигуне, яка це локація?',
    canGuessMany: 'Шпигуни, яка це локація?',
    canGuessNear: 'Шпигуне, яке слово в решти?',
    canGuessNearMany: 'Шпигуни, яке слово в решти?',
    /** The location is open first (the spy named it), the spy still closed. */
    placeFirst: 'То хто шпигун?',
    back: 'Ще поговоримо',
  },

  reveal: {
    /** {name} of the set the location came from. */
    fromSet: 'з набору «{name}»',
    again: 'Ще раунд',
    againFailed: 'Не вдалося почати новий раунд.',
    people: 'Хто грає',
    /** Back to the setup screen. */
    setup: 'Як граємо',
  },

  card: {
    hintSpy: 'Не видай себе. Слухай і вгадай, про що всі говорять.',
    hintCivilian: 'Це знають усі, крім шпигуна. Говори натяками.',
    hintNear: 'Може, саме в тебе. Говори натяками.',
    /** The cover's primary action (a tap). */
    open: 'Відкрити роль',
    openNear: 'Відкрити слово',
  },
};
