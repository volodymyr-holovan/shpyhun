/** Ukrainian UI text: spy.online (online «Шпигун»). Contract: docs/concepts/07-online-ui-contract.md. */
export const online = {
  /** Phases (screen titles). */
  phase: {
    lobby: 'Кімната',
    deal: 'Ролі',
    round: 'Раунд',
    vote: 'Голосування',
    results: 'Підсумок',
    reveal: 'Розкриття',
  },
  deal: 'Роздати',
  nextRound: 'Ще раунд',
  needPlayers: 'Потрібно від 3 до 16 гравців',
  /** Own card. */
  show: 'Показати',
  hide: 'Сховати',
  myRole: 'Моя роль',
  /** {ready} of {total}. */
  readyCount: 'Ролі подивилися: {ready}/{total}',
  startRound: 'Почати раунд',
  /** {name} begins asking. */
  starter: 'Починає: {name}',
  /** Public re-check counter: tn('spy.online.rechecked', n, { name }). */
  rechecked: { one: '{name} ще {n} раз дивився роль', few: '{name} ще {n} рази дивився роль', many: '{name} ще {n} разів дивився роль', other: '{name} ще {n} раз дивився роль' },
  /** «Не проголосували»: tn('spy.online.notVoted', n). */
  notVoted: { one: 'Не проголосував {n} гравець', few: 'Не проголосували {n} гравці', many: 'Не проголосували {n} гравців', other: 'Не проголосували {n} гравця' },
  waitingNextRound: 'Ти в наступному раунді',
  /** Timer (admin). */
  pause: 'Пауза',
  resume: 'Далі',
  addMinute: '+1 хв',
  /** Vote «Хто шпигун?». */
  openVote: 'Голосування',
  voteTitle: 'Хто шпигун?',
  votedCount: 'Проголосували: {voted}/{total}',
  closeVote: 'Закрити голосування',
  /** Before the admin closes a vote with missing ballots (after the notVoted line). */
  closeVoteMissing: 'Закрити голосування без них?',
  continueRound: 'Грати далі',
  tallyLine: '{name} — {votes}',
  /** The spy's guess. */
  guessButton: 'Я знаю локацію',
  guessTitle: 'Яка це локація?',
  guessConfirm: 'Назвати «{location}»? Раунд закінчиться.',
  guessRight: 'Шпигун {name} назвав: {location} — вгадав',
  guessWrong: 'Шпигун {name} назвав: {location} — не вгадав',
  /** Reveal. */
  revealButton: 'Відкрити ролі',
  revealLocation: 'Локація: {location}',
  revealSpies: 'Шпигун: {names}',
  /** Who still has to look at the card; {names} is a list. */
  waitingFor: 'Чекаємо: {names}',
  /** Under the vote title. */
  voteChange: 'Голос можна змінити, доки голосування відкрите.',
  /** Settings summary in the lobby. */
  spiesAuto: 'шпигуни — авто',
  timerAuto: 'таймер — авто',
  /** Value of a lobby row set to automatic. */
  auto: 'авто',
  /** The guess picker's button. */
  guessName: 'Назвати',
  /** Waiting for the admin after the vote or the reveal. */
  waitingResults: 'Чекаємо, поки адмін вирішить, що далі.',
  /** Lobby setting. */
  allowGuess: 'Шпигун може вгадувати локацію',
};
