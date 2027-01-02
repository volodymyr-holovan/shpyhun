/** English UI text: core.deal (the secret deal on one phone and the closed answers, the same in every game). */
export const deal = {
  menu: 'Game menu',
  countLabel: 'Player {index} of {total}',
  /** The counter in the top band. */
  count: '{index}\u00a0of\u00a0{total}',
  hintOthers: 'Everyone else, look away.',
  /** On the cover of a player without a name: opens a sheet with one field. */
  writeName: 'Add your name',
  nameTitle: 'Your name?',
  nameSave: 'Save',
  /** Above the word, the same on every card. */
  forYou: '{name}, your eyes only',
  /** The pass button: big word + the next player. */
  passWord: 'Pass it on',
  passSub: 'next: {name}',
  /** The last player's button: the phone goes on the table next. Also closes a second look. */
  hideWord: 'Hide',
  hideSub: 'put it down',
  /** The second look, in the middle of the game. */
  recheckNote: 'The phone tells everyone who looked again.',
  recheckHint: 'Everyone else, look away.',
  /** Who looked twice: auditItem entries joined with auditSeparator; one look is the name alone. */
  auditItem: '{name} ×{count}',
  auditOnce: '{name}',
  auditSeparator: ', ',
  /** On a closed answer of the last screen. */
  openAnswer: 'Reveal',

  /** The same in the ⋯ menu and at the end of every game that goes round the table (core/ui/turn.tsx). */
  exit: 'Leave the game',
  people: 'Change players',
  ended: 'Game over',
  toHome: 'Back to start',
};
