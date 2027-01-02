/** English UI text: core.people (who plays: the count or the names, one sheet for every game). */
export const people = {
  title: 'Who’s playing?',
  /** What a seat is called without a name; {n} is 1-based. */
  seat: 'Player {n}',
  /** aria-label of the count's stepper. */
  countLabel: 'players',
  /** Under the big count: tn('core.people.count', n, { bare: true }). */
  count: { one: 'player', other: 'players' },
  /** The same when the count comes from the list of names. */
  countNamed: { one: 'player from the list', other: 'players from the list' },
  useNames: 'Play with names',
  useNamesHint: 'Otherwise you’ll be “Player 1”, “Player 2” and so on.',
  namePlaceholder: 'Name',
  newName: 'New player’s name',
  add: 'Add a player',
  /** The empty list. */
  empty: 'Add names in the order you sit: that’s how the phone goes round.',
  hint: 'The phone goes round in this order. Untick anyone who isn’t here today.',
  full: 'The list is too long. Delete people who no longer play.',
  removed: '{name}: deleted',
  undo: 'Undo',
  playsToday: '{name} is playing today',
  rename: 'New name',
  up: '{name}: move up',
  down: '{name}: move down',
  remove: '{name}: delete',
  order: 'Change the order',
  orderDone: 'The order is set',
  /** {n}: marked people; {min}: the least the game needs. */
  tooFew: 'Players: {n}. You need at least {min}.',
  /** {n}: marked people, {max}: the most the game seats. */
  tooMany: '{n} ticked, but only {max} can play. We’ll take the first ones on the list.',
  done: 'Done',

  /** On a setup page, {value} is underlined and opens the sheet. */
  sayNoNames: 'We play {value}',
  sayNoNamesValue: 'without names',
  sayNames: '{value} are playing',
  sayOneName: '{value} is playing',
  listJoin: ', ',
  listMore: '{names} and {n} more',
  /** Under the button that cannot start yet. {min}: the least the game needs. */
  markMore: 'Tick at least {min} people who are playing today.',
  addNames: 'Add more names: you need at least {min}.',
};
