/** German UI text: spy.online (online «Spion»). Contract: docs/concepts/07-online-ui-contract.md. */
export const online = {
  deal: 'Austeilen',
  nextRound: 'Neue Runde',
  /** Admin, after a round. */
  toLobby: 'Zum Raum',
  needPlayers: 'Es müssen 3 bis 16 Spieler verbunden sein.',
  /** «Ähnliches Wort» is chosen; {names}: whose app is older and would tell the spy who they are. */
  tooOld: 'Für „Ähnliches Wort“ fehlt hier noch das App-Update: {names}.',
  /** Own card. */
  show: 'Rolle aufdecken',
  myRole: 'Meine Rolle',
  /** While the others are still looking at their cards. */
  readyTitle: 'Rolle gesehen: {ready}\u00a0von\u00a0{total}',
  readyTitleNear: 'Wort gesehen: {ready}\u00a0von\u00a0{total}',
  startRound: 'Ohne sie starten',
  /** The admin came back after the deal: no card, but the round is still led from here. */
  adminUnseated: 'Diese Runde läuft ohne dich, aber du leitest sie.',
  /** The room is held by a phone with an older version. */
  oldHost: 'Das ging nicht. Vielleicht ist die App auf dem Gerät mit dem Spiel zu alt.',
  /** Public re-check counter: tn('spy.online.rechecked', n, { name }). */
  rechecked: 'Rolle noch mal angesehen: {list}',
  /** tn('spy.online.notVoted', n). */
  notVoted: { one: '{n} Stimme fehlt noch', other: '{n} Stimmen fehlen noch' },
  waitingNextRound: 'Die Runde läuft schon',
  waitingNextRoundNote: 'Ab der nächsten bist du dabei.',
  /** Vote. */
  voteTitle: 'Wer ist der Spion?',
  /** Under the vote title. */
  voteChange: 'Umentscheiden geht, solange noch jemand abstimmt.',
  votedCount: 'Abgestimmt: {voted}\u00a0von\u00a0{total}',
  closeVote: 'Stimmen auszählen',
  /** Before the admin closes a vote with missing ballots (after the notVoted line). */
  closeVoteMissing: 'Trotzdem auszählen?',
  /** The tally: the name with most votes is the heading. */
  resultsTop: 'Die meisten Stimmen',
  resultsTie: 'Gleichstand',
  resultsNone: 'Niemand hat abgestimmt',
  continueRound: 'Wir reden noch',
  voteAgain: 'Noch mal abstimmen',
  revealButton: 'Auflösen',
  waitingResults: 'Mal sehen, was der Admin entscheidet.',
  /** The spy's guess. */
  guessButton: 'Ich weiß den Ort',
  /** That button on a civilian's phone (it is on every phone when second looks are off). */
  guessOnlySpy: 'Den Ort darf nur der Spion nennen.',
  guessTitle: 'Welcher Ort ist es?',
  guessConfirm: '„{location}“ nennen? Dann ist die Runde vorbei.',
  /** The guess picker's button. */
  guessName: 'Nennen',
  guessRight: '{name}: „{location}“. Erraten!',
  guessWrong: '{name}: „{location}“. Leider daneben.',
  /** Lobby setting. */
  allowGuess: 'Spion darf den Ort nennen',
  allowGuessHint: 'Mit einem Knopf auf seiner Karte, einmal pro Runde.',
};
