/** Ukrainian UI text: core.online (online play, any game). Contract: docs/concepts/07-online-ui-contract.md. */
export const online = {
  /** Entry points. */
  play: 'Грати з різних пристроїв',
  /** The same, as the title of the entry screen (it has to fit 320 px). */
  title: 'З різних пристроїв',
  create: 'Створити кімнату',
  join: 'Приєднатися',
  /** On the menu: back into the room this phone is or was in. */
  backTo: 'До кімнати {code}, «{game}»',
  codeLabel: 'Код кімнати',
  /** Placeholder of the code field: what a code looks like. */
  codeHint: 'XXXXX',
  nameLabel: 'Твоє ім’я',
  nameHint: 'Необов’язково',
  share: 'Поділитися',
  /** Title of the system share sheet. */
  shareTitle: 'Запрошення в кімнату',
  /** Share-sheet text; {code} is a code such as «A7K3M». The room link follows on its own line. */
  shareText: 'Код кімнати «Шпигуна»: {code}',
  copy: 'Скопіювати код',
  copied: 'Код скопійовано',
  /** The code and the link were copied (no system share sheet). */
  inviteCopied: 'Запрошення скопійовано',
  /** A room link was opened while something is unfinished; {game} is its name, {code} a room code. */
  linkAsk: 'Приєднатися до кімнати?',
  linkAskGame: 'На цьому пристрої є незавершена гра «{game}». Вона збережеться, до неї можна повернутися з меню.',
  linkAskRoom: 'Цей пристрій ще в кімнаті {code} («{game}»). Щоб повернутися туди потім, знадобиться її код.',
  linkStay: 'Повернутися до гри',
  /** The code led to a room of another game, and the app went there; {game} is its name. */
  otherGame: 'Це кімната гри «{game}»',
  /** A room link opened in an Android browser: the installed app can take it over. */
  openApp: 'Відкрити в застосунку',
  leave: 'Вийти з кімнати',
  /** States. */
  searching: 'Шукаємо кімнату…',
  /** Joining a room with a game in progress: the admin has to let this phone in. */
  asking: 'Гра вже йде. Чекаємо, поки адмін пустить.',
  /** Joining: back to a saved room, or the room looks for the seat of this name. */
  returning: 'Повертаємо тебе в гру…',
  waitingHost: 'Чекаємо на пристрій, де йде гра…',
  lost: 'Немає зв’язку',
  /** The same as `waitingHost`, in the band. */
  waitingShort: 'Чекаємо зв’язку…',
  /** Presence of a player. */
  presence: {
    online: 'на зв’язку',
    unstable: 'нестабільний зв’язок',
    offline: 'офлайн',
  },
  /** Marks next to names. */
  adminMark: 'адмін',
  actingMark: 'замість адміна',
  youMark: 'ти',
  /** Errors (net store `error`). */
  errors: {
    noRelay: 'Немає зв’язку з сервером кімнат. Перевір інтернет.',
    notFound: 'Кімнату не знайдено. Перевір код.',
    kicked: 'Адмін вилучив тебе з кімнати.',
    badCode: 'У коді щонайменше 5 літер і цифр.',
    clock: 'Перевір час на пристрої: він помітно відстає або поспішає.',
    denied: 'Адмін не пустив тебе в кімнату.',
    full: 'У кімнаті вже немає вільних місць.',
    wrongGame: 'Це код кімнати іншої гри.',
    otherVersion: 'Кімнату створено в іншій версії застосунку. Оновіть його на всіх пристроях.',
    /** This device's seat went on with another device of the same name. */
    moved: 'Твоє місце тепер на іншому пристрої. Якщо він закритий, увійди з тим самим ім’ям і кодом.',
  },
  /** Notices (net store `notices`); {name} is a player's name. */
  notices: {
    /** Somebody came back to their seat with another device: everyone sees it, so no seat is taken in silence. */
    returned: '{name} повертається з іншого пристрою',
    actingAdmin: '{name} діє замість адміна',
    adminBack: '{name} знову адмін',
    /** A message did not fit on the wire; it is retried (never silently dropped). */
    tooBig: 'Стан гри не вмістився в повідомлення. Пробуємо ще раз.',
  },
  /** Late-join approval (the admin's prompt); {name} is the joiner's name. */
  askTitle: '{name} хоче приєднатися',
  askNoName: 'Новий гравець',
  askBody: 'Гра вже йде. Поки що це буде глядач, а в наступній грі — гравець.',
  admit: 'Пустити',
  deny: 'Ні',
  /** Admin actions. */
  admin: {
    transfer: 'Передати права',
    transferConfirm: 'Передати права адміна гравцю {name}?',
    kick: 'Вилучити з кімнати',
    kickConfirm: 'Вилучити гравця {name} з кімнати?',
  },
  /** The online screens load on demand. */
  loadFailed: 'Не вдалося завантажити онлайн-гру. Перевір інтернет і спробуй ще раз.',
  /** Back to a room after the app was closed; {code} is the room code. */
  resume: 'Повернутися в кімнату {code}',
  /** The menu, after this phone lost a room; {game} is the game's name. */
  dropped: '«{game}»: гра триває без тебе. Кімната {code}.',
  droppedLobby: '«{game}»: кімната {code} чекає на тебе.',
  droppedBack: 'Повернутися',
  /** Lobby: the title, the list of people. */
  room: 'Кімната',
  players: 'Гравці',
  waitingAdmin: 'Чекаємо, поки адмін почне.',
  /** Closes the own card. */
  hideCard: 'Сховати',
  /** Who still has to look at the card; {names} is a list. */
  waitingFor: 'Чекаємо: {names}',
  /** Somebody who came in the middle of a round. */
  waitRound: 'Раунд уже йде. У наступному ти теж граєш.',
  /** On the phones of those who wait for the admin's next step. */
  adminLeads: 'Далі веде адмін.',
  /** Leaving a room. */
  leaveConfirm: 'Вийти з кімнати?',
  leaveBody: 'Повернутися можна з тим самим ім’ям і кодом.',
  stay: 'Залишитися',
  /** The connection sheet. */
  connTitle: 'Кімната і зв’язок',
  /** {open} of {total} relays connected. */
  relays: 'Сервери кімнат: {open} із {total}',
  /** Who holds the game now; {name}. */
  hostIs: 'Гра йде на пристрої гравця {name}',
  hostIsMe: 'Гра йде на твоєму пристрої',
  /** Privacy line shown once at the online entry (CLAUDE.md rule 5). */
  /** A link after it. */
  /** Followed by the link. */
  accept: 'Заходячи, ти погоджуєшся з',
  rules: 'правилами кімнат',
  privacy: 'Пристрої зв’язуються через чужі публічні сервери. Гру вони прочитати не можуть, бачать лише IP-адресу.',
};
