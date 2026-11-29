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
    toGame: 'До гри',
    /** Followed by a space and the next player's name (styled separately). */
    nextTo: 'Далі:',
    leadDone: 'Готово',
    leadFirst: 'Почнімо з тебе',
    leadNext: 'Тепер черга',
    hintLast: 'Усе ясно? Тисни «До гри» вгорі.',
    hintNext: 'Усе ясно? Тисни «Далі» вгорі й передай телефон.',
    hintOthers: 'Решта — не підглядайте.',
  },

  /** Everyone has seen their card; the phone goes on the table. */
  ready: {
    codeline: 'Операція {time} · ролі роздано',
    title: 'Покладіть телефон посеред столу',
    leadWords: 'Кожен по черзі каже одне слово про локацію. Шпигун — теж, і йому доведеться імпровізувати.',
    leadQuestions: 'Ставте одне одному питання про локацію. Відповідайте так, щоб свої зрозуміли, а шпигун — ні.',
    startWithTimer: 'Почати раунд і таймер',
    start: 'Почати раунд',
  },

  round: {
    codeline: 'Операція {time}',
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
    ruleWords: 'Далі — по колу, у тому ж порядку, що й телефон. Одне слово на людину; після одного-двох кіл — обговорення й голосування.',
    ruleQuestions: 'Не можна питати того, хто щойно питав вас. Підозрюєте когось — зупиняйте гру й голосуйте.',
    timeUp: 'Час вийшов. Хто брехав?',
    timerLabel: 'До кінця операції',
    paused: 'Пауза',
    pause: 'Пауза',
    resume: 'Продовжити',
    addMinute: '+1 хв',
    noTimer: 'Без таймера. Голосуйте, коли будете готові.',
    /** Audit lines: {list} is auditItem entries joined with auditSeparator. */
    auditOpens: 'Під час роздачі відкривали кілька разів: {list}',
    auditChecks: 'Перевіряли роль: {list}',
    auditItem: '{name} ×{count}',
    auditSeparator: ', ',
    locations: 'Локації',
    myRole: 'Моя роль',
    finish: 'Завершити й розкрити',
    finishHint: 'Утримуйте секунду',
    locationsTitle: 'Локації · {count}',
    searchLocation: 'Пошук локації',
    nothingFound: 'Нічого не знайшлося.',
    recheckTitle: 'Чия роль?',
    recheckNote: 'Кожна перевірка видна всім на екрані раунду.',
    recheckHint: 'Дивиться лише {name}. Решта — відверніться.',
  },

  reveal: {
    classified: 'Розсекречено',
    location: 'Локація',
    spy: 'Шпигун',
    spies: 'Шпигуни',
    again: 'Ще раунд',
    againFailed: 'Не вдалося почати новий раунд.',
    setup: 'Налаштувати гру',
  },

  /** The role card and the press-and-hold pad. */
  card: {
    secret: 'Цілком таємно',
    forYou: '{name} — лише тобі',
    hintSpy: 'Слухай уважно, не видай себе — і вгадай локацію.',
    hintCivilian: 'Говори натяками: свої зрозуміють, шпигун — ні.',
    padTap: 'Торкнись',
    padRelease: 'Відпусти',
    padHold: 'Тримай',
    padHides: 'і роль сховається',
    padSee: 'щоб побачити свою роль',
  },
};
