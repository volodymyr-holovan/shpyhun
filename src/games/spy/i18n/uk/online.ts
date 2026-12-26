/** Ukrainian UI text: spy.online (online «Шпигун»). Contract: docs/concepts/07-online-ui-contract.md. */
export const online = {
  deal: 'Роздати ролі',
  nextRound: 'Ще раунд',
  /** Admin, after a round. */
  toLobby: 'До кімнати',
  needPlayers: 'Потрібно від 3 до 16 гравців на зв’язку.',
  /** «Схоже слово» is chosen; {names}: whose app is older and would tell the spy who they are. */
  tooOld: 'У «Схоже слово» можна грати, коли застосунок оновлять: {names}.',
  /** Own card. */
  show: 'Відкрити роль',
  hide: 'Сховати',
  myRole: 'Моя роль',
  /** While the others are still looking at their cards. */
  readyTitle: 'Роль подивилися {ready}\u00a0із\u00a0{total}',
  readyTitleNear: 'Слово подивилися {ready}\u00a0із\u00a0{total}',
  /** Who still has to look at the card; {names} is a list. */
  waitingFor: 'Чекаємо: {names}',
  startRound: 'Почати без них',
  /** The admin came back after the deal: no card, but the round is still led from here. */
  adminUnseated: 'Цей раунд іде без тебе, але керуєш ти.',
  /** The room is held by a phone with an older version. */
  oldHost: 'Не вийшло. Можливо, на пристрої, де йде гра, стара версія застосунку.',
  /** Public re-check counter: tn('spy.online.rechecked', n, { name }). */
  rechecked: 'Перевіряли роль: {list}',
  /** tn('spy.online.notVoted', n). */
  notVoted: { one: 'Не проголосував {n} гравець', few: 'Не проголосували {n} гравці', many: 'Не проголосували {n} гравців', other: 'Не проголосували {n} гравця' },
  waitingNextRound: 'Раунд уже йде',
  waitingNextRoundNote: 'У наступному ти теж граєш.',
  /** Vote. */
  voteTitle: 'Хто шпигун?',
  /** Under the vote title. */
  voteChange: 'Голос можна змінити, доки голосують інші.',
  votedCount: 'Проголосували {voted}\u00a0із\u00a0{total}',
  closeVote: 'Порахувати голоси',
  /** Before the admin closes a vote with missing ballots (after the notVoted line). */
  closeVoteMissing: 'Порахувати без них?',
  /** The tally: the name with most votes is the heading. */
  resultsTop: 'Найбільше голосів',
  resultsTie: 'Порівну',
  resultsNone: 'Ніхто не проголосував',
  continueRound: 'Ще поговоримо',
  voteAgain: 'Голосуємо ще раз',
  revealButton: 'Відкрити відповіді',
  waitingResults: 'Чекаємо, що вирішить адмін.',
  /** The spy's guess. */
  guessButton: 'Я знаю локацію',
  /** That button on a civilian's phone (it is on every phone when second looks are off). */
  guessOnlySpy: 'Локацію називає лише шпигун.',
  guessTitle: 'Яка це локація?',
  guessConfirm: 'Назвати «{location}»? Раунд закінчиться.',
  /** The guess picker's button. */
  guessName: 'Назвати',
  guessRight: '{name}: «{location}». Вгадано!',
  guessWrong: '{name}: «{location}». Не вгадано.',
  /** Lobby setting. */
  allowGuess: 'Шпигун може назвати локацію',
  allowGuessHint: 'Кнопкою на своїй картці, один раз за раунд.',
};
