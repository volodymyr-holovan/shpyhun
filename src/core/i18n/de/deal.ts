/** German UI text: core.deal (the secret deal on one phone and the closed answers, the same in every game). */
export const deal = {
  menu: 'Spielmenü',
  countLabel: 'Spieler {index} von {total}',
  /** The counter in the top band. */
  count: '{index}\u00a0von\u00a0{total}',
  hintOthers: 'Alle anderen schauen weg.',
  /** On the cover of a player without a name: opens a sheet with one field. */
  writeName: 'Name eintragen',
  nameTitle: 'Wie heißt du?',
  nameSave: 'Eintragen',
  /** Above the word, the same on every card. */
  forYou: '{name}, nur für dich',
  /** The pass button: big word + the next player. */
  passWord: 'Weitergeben',
  passSub: 'an {name}',
  /** The last player's button: the phone goes on the table next. Also closes a second look. */
  hideWord: 'Verdecken',
  hideSub: 'und hinlegen',
  /** The second look, in the middle of the game. */
  recheckNote: 'Das Handy verrät allen, wer noch mal geschaut hat.',
  recheckHint: 'Alle anderen schauen weg.',
  /** Who looked twice: auditItem entries joined with auditSeparator; one look is the name alone. */
  auditItem: '{name} ×{count}',
  auditOnce: '{name}',
  auditSeparator: ', ',
  /** On a closed answer of the last screen. */
  openAnswer: 'Aufdecken',

  /** The same in the ⋯ menu and at the end of every game that goes round the table (core/ui/turn.tsx). */
  exit: 'Spiel verlassen',
  people: 'Spieler ändern',
  ended: 'Spiel beendet',
  toHome: 'Zum Start',
};
