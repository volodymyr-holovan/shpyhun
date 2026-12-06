/** Ukrainian UI text: core.online (online play, any game). Contract: docs/concepts/07-online-ui-contract.md. */
export const online = {
  /** Entry points. */
  play: 'Грати онлайн',
  create: 'Створити кімнату',
  join: 'Приєднатися',
  codeLabel: 'Код кімнати',
  /** Placeholder of the code field (12 digits). */
  codeHint: '0000-0000-0000',
  nameLabel: 'Твоє ім’я',
  nameHint: 'Необов’язково',
  share: 'Поділитися кодом',
  /** Share-sheet text; {code} is formatted «4821-0937-5512». */
  shareText: 'Код кімнати «Шпигуна»: {code}',
  copy: 'Скопіювати код',
  copied: 'Код скопійовано',
  leave: 'Вийти з кімнати',
  retry: 'Ще раз',
  /** States. */
  searching: 'Шукаємо кімнату…',
  waitingHost: 'Чекаємо на хоста…',
  lost: 'Немає зв’язку',
  /** Presence of a player. */
  presence: {
    online: 'на зв’язку',
    unstable: 'нестабільний зв’язок',
    offline: 'офлайн',
  },
  /** Marks next to names. */
  hostMark: 'тримає гру',
  adminMark: 'адмін',
  actingMark: 'замість адміна',
  youMark: 'ти',
  /** Errors (net store `error`). */
  errors: {
    noRelay: 'Немає зв’язку з сервером кімнат. Перевір інтернет.',
    notFound: 'Кімнату не знайдено. Перевір код.',
    kicked: 'Адмін вилучив тебе з кімнати.',
    badCode: 'Код — це 12 цифр.',
    clock: 'Перевір час на телефоні: він помітно відстає або поспішає.',
  },
  /** Notices (net store `notices`); {name} is a player's name. */
  notices: {
    hostChanged: 'Тепер гру тримає {name}',
    becameHost: 'Тепер гру тримає твій телефон',
    actingAdmin: '{name} діє замість адміна',
    adminBack: '{name} знову адмін',
  },
  /** Admin actions. */
  admin: {
    transfer: 'Передати права',
    transferConfirm: 'Передати права адміна гравцю {name}?',
    kick: 'Вилучити з кімнати',
    kickConfirm: 'Вилучити {name} з кімнати?',
  },
  /** Privacy line shown once at the online entry (CLAUDE.md rule 5). */
  privacy: 'Онлайн-гра йде через публічні сервери Nostr. Усе, що передається, зашифровано ключем кімнати; сервери бачать лише адресу пристрою.',
};
