/** English UI text: spy.online (online «Spy»). Contract: docs/concepts/07-online-ui-contract.md. */
export const online = {
  deal: 'Deal the roles',
  nextRound: 'New round',
  /** Admin, after a round. */
  toLobby: 'To the room',
  needPlayers: 'You need 3 to 16 players online.',
  /** «Similar word» is chosen; {names}: whose app is older and would tell the spy who they are. */
  tooOld: '“Similar word” needs a newer app. Who has to update: {names}.',
  /** Own card. */
  show: 'Reveal my role',
  myRole: 'My role',
  /** While the others are still looking at their cards. */
  readyTitle: 'Roles seen: {ready}\u00a0of\u00a0{total}',
  readyTitleNear: 'Words seen: {ready}\u00a0of\u00a0{total}',
  startRound: 'Start without them',
  /** The admin came back after the deal: no card, but the round is still led from here. */
  adminUnseated: 'You’re not in this round, but you’re running it.',
  /** The room is held by a phone with an older version. */
  oldHost: 'That didn’t work. Maybe the app is too old on the device with the game.',
  /** Public re-check counter: {list} of names. */
  rechecked: 'Second look at a role: {list}',
  /** tn('spy.online.notVoted', n). */
  notVoted: { one: '{n} player hasn’t voted', other: '{n} players haven’t voted' },
  waitingNextRound: 'The round is on',
  waitingNextRoundNote: 'You join in the next one.',
  /** Vote. */
  voteTitle: 'Who’s the spy?',
  /** Under the vote title. */
  voteChange: 'You can change your vote until everyone has voted.',
  votedCount: 'Voted: {voted}\u00a0of\u00a0{total}',
  closeVote: 'Count the votes',
  /** Before the admin closes a vote with missing ballots (after the notVoted line). */
  closeVoteMissing: 'Count without them?',
  /** The tally: the name with most votes is the heading. */
  resultsTop: 'Most votes',
  resultsTie: 'A tie',
  resultsNone: 'Nobody voted',
  continueRound: 'Keep talking',
  voteAgain: 'Vote again',
  revealButton: 'Reveal the answers',
  waitingResults: 'Waiting for the admin to decide.',
  /** The spy's guess. */
  guessButton: 'I know the location',
  /** That button on a civilian's phone (it is on every phone when second looks are off). */
  guessOnlySpy: 'Only the spy can name the location.',
  guessTitle: 'What’s the location?',
  guessConfirm: 'Name “{location}”? The round will end.',
  /** The guess picker's button. */
  guessName: 'Name it',
  guessRight: '{name}: “{location}”. Right!',
  guessWrong: '{name}: “{location}”. Wrong.',
  /** Lobby setting. */
  allowGuess: 'Spy can name the location',
  allowGuessHint: 'With a button on their card, once a round.',
};
