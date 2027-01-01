/** The game menu and the app-wide notices shown on it. */
export const menu = {
  /** The name of the browser's tab. */
  pageTitle: 'Шпигун, Мафія, Бункер, Alias та інші ігри для компанії',
  gamesLabel: 'Ігри',
  settings: 'Налаштування',
  share: 'Поділитися іграми',
  /** Share text; the address follows on its own line. */
  shareText: 'Ігри для компанії: «Шпигун», «Мафія», «Бункер», «Alias» та інші. Відкриваються на будь-якому телефоні:',
  shareCopied: 'Посилання скопійовано',
  unfinished: 'Незавершена гра',
  /** On a game that has no words in the language in use. */
  coming: 'Ще в розробці',
  /** In a language that is only begun, over the languages that have games. */
  noGames: 'Цією мовою ігор ще немає. Виберіть, якою грати:',
  playersRange: '{min}–{max} {noun}',
  /** The page of games. The field of the search, and the name of the button that leads there. */
  find: 'Знайти гру',
  /** The same on the menu, where the buttons stand beside it. */
  findShort: 'Пошук',
  howMany: 'Скільки нас?',
  us: 'Нас {min}',
  usRange: 'Нас {min}–{max}',
  /** «Велика компанія». */
  usFrom: 'Нас від {min}',
  showForUs: 'Показати ігри',
  anyNumber: 'Неважливо',
  which: 'Які ігри',
  andAlso: 'І ще',
  show: { one: 'Показати {n} гру', few: 'Показати {n} гри', many: 'Показати {n} ігор', other: 'Показати {n} гри' },
  noneSuch: 'Таких ігор ще немає',
  anyKind: 'Будь-які',
  favourites: 'Улюблені',
  favourite: '{game}: улюблена',
  yours: 'Ваші',
  notFound: 'Такої гри ще немає',
  /** Under it, when some games at least suit the number of people. */
  butThese: 'А ці вам підійдуть.',
  all: 'Показати всі',
  found: { one: 'Знайдено {n} гру', few: 'Знайдено {n} гри', many: 'Знайдено {n} ігор', other: 'Знайдено {n} гри' },
  kinds: {
    roles: 'Ролі й блеф',
    talk: 'Суперечки',
    words: 'Слова',
    draw: 'Малюнки',
    quiz: 'Знання',
    moves: 'Рухи',
    cards: 'Карти й кубики',
  },
  /** After the kinds in one line: «Малюнки, тихі». */
  tags: {
    teams: 'командні',
    hidden: 'з таємницею',
    host: 'з ведучим',
    quiet: 'тихі',
    loud: 'гучні',
    short: 'короткі',
    long: 'довгі',
    kids: 'з дітьми',
    adult: 'для дорослих',
  },
  storageUnavailable: 'Браузер не дозволяє зберігати дані: налаштування й набори зникнуть після закриття.',
  storageQuota: 'Пам’ять для даних заповнена. Збережіть резервну копію й видаліть кілька власних наборів.',
  storageCorrupt: 'Частину збережених даних не вдалося прочитати — їх замінено стандартними.',
  close: 'Закрити',
};
