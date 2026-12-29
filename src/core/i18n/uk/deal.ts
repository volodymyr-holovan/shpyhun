/** Ukrainian UI text: core.deal (the secret deal on one phone and the closed answers, the same in every game). */
export const deal = {
  menu: 'Меню гри',
  countLabel: 'Гравець {index} із {total}',
  /** The counter in the top band. */
  count: '{index}\u00a0із\u00a0{total}',
  hintOthers: 'Решта — не дивіться.',
  /** On the cover of a player without a name: opens a sheet with one field. */
  writeName: 'Вписати ім’я',
  nameTitle: 'Як тебе звати?',
  nameSave: 'Записати',
  /** Above the word, the same on every card. */
  forYou: '{name}, це лише тобі',
  /** The pass button: big word + the next player (no dative: names don't decline reliably). */
  passWord: 'Передати',
  passSub: 'далі {name}',
  /** The last player's button: the phone goes on the table next. Also closes a second look. */
  hideWord: 'Сховати',
  hideSub: 'і на стіл',
  /** The second look, in the middle of the game. */
  recheckNote: 'Телефон покаже всім, хто дивився ще раз.',
  recheckHint: 'Решта — відверніться.',
  /** Who looked twice: auditItem entries joined with auditSeparator; one look is the name alone. */
  auditItem: '{name} ×{count}',
  auditOnce: '{name}',
  auditSeparator: ', ',
  /** On a closed answer of the last screen. */
  openAnswer: 'Відкрити',

  /** The same in the ⋯ menu and at the end of every game that goes round the table (core/ui/turn.tsx). */
  exit: 'Вийти з гри',
  people: 'Змінити гравців',
  ended: 'Гру завершено',
  toHome: 'На початок',
};
