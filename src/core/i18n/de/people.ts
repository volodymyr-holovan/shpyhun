/** German UI text: core.people (who plays: the count or the names, one sheet for every game). */
export const people = {
  title: 'Wer spielt mit?',
  /** What a seat is called without a name; {n} is 1-based. */
  seat: 'Spieler {n}',
  /** aria-label of the count's stepper. */
  countLabel: 'Spieler',
  /** Under the big count: tn('core.people.count', n, { bare: true }). */
  count: { one: 'Spieler', other: 'Spieler' },
  /** The same when the count comes from the list of names. */
  countNamed: { one: 'Spieler aus der Liste', other: 'Spieler aus der Liste' },
  useNames: 'Mit Namen spielen',
  useNamesHint: 'Sonst heißt ihr „Spieler 1“, „Spieler 2“ und so weiter.',
  namePlaceholder: 'Name',
  newName: 'Wer kommt dazu?',
  add: 'Hinzufügen',
  /** The empty list. */
  empty: 'Tragt euch so ein, wie ihr am Tisch sitzt: So wandert das Handy.',
  hint: 'In dieser Reihenfolge wandert das Handy. Wer heute fehlt, bekommt kein Häkchen.',
  full: 'Die Liste ist zu lang. Löscht alle, die nicht mehr mitspielen.',
  removed: '{name} ist gelöscht',
  undo: 'Rückgängig',
  playsToday: '{name} spielt heute mit',
  rename: 'Neuer Name',
  up: '{name}: nach oben',
  down: '{name}: nach unten',
  remove: '{name}: löschen',
  order: 'Reihenfolge ändern',
  orderDone: 'Reihenfolge passt',
  /** {n}: marked people; {min}: the least the game needs. */
  tooFew: 'Spieler: {n}. Ihr braucht mindestens {min}.',
  /** {n}: marked people, {max}: the most the game seats. */
  tooMany: '{n} angehakt, aber nur {max} können spielen. Wir nehmen die ersten der Liste.',
  done: 'Fertig',

  /** On a setup page, {value} is underlined and opens the sheet. */
  sayNoNames: 'Wir spielen {value}',
  sayNoNamesValue: 'ohne Namen',
  sayNames: 'Es spielen {value}',
  sayOneName: 'Es spielt {value}',
  listJoin: ', ',
  listMore: '{names} und noch {n}',
  /** Under the button that cannot start yet. {min}: the least the game needs. */
  markMore: 'Hakt mindestens {min} Leute an, die heute mitspielen.',
  addNames: 'Tragt noch Namen ein: Ihr braucht mindestens {min}.',
};
