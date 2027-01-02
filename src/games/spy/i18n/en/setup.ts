/**
 * English UI text: spy.setup. The setup is said: one short clause to a line, {value} is the part
 * that can be changed (underlined), and the whole line opens its sheet.
 */
export const setup = {
  title: 'New game',

  /** «We look for one spy». */
  saySpies: 'We look for {value}',
  spies1: 'one spy',
  spies2: 'two spies',
  spies3: 'three spies',
  spies4: 'four spies',
  sayWords: 'We give {value}',
  sayWordsValue: 'one-word clues',
  sayQuestions: 'We ask {value}',
  sayQuestionsValue: 'questions',
  /** «Similar word»; {value}. */
  sayNear: 'The spy has {value}',
  sayNearMany: 'The spies have {value}',
  sayNearValue: 'a similar word',
  sayNoTimer: 'We play {value}',
  sayNoTimerValue: 'without a timer',
  /** {value}: "6 minutes". */
  sayTimer: 'A round lasts {value}',
  /** {value}: "“Classics”", "“Classics”, “Sweet tooth”", "“Classics”, “Sweet tooth” and 2 more". */
  saySet: 'We use the set {value}',
  saySets: 'We use the sets {value}',
  sayNoSets: 'The set {value}',
  sayNoSetsValue: 'is missing',
  setsJoin: ', ',
  setsMore: '{names} and {n} more',
  setName: '“{name}”',
  sayNoNames: 'We play {value}',
  sayNoNamesValue: 'without names',
  /** {value}: "Mara, Jonas and 4 more". */
  sayNames: '{value} are playing',
  /** The same with one name in the list. */
  sayOneName: '{value} is playing',
  /** Changed rules, each on its own line, so nothing is on silently. */
  sayTheme: 'The spy {value}',
  sayThemeValue: 'knows the set',
  sayKnow: 'The spies {value}',
  sayKnowValue: 'know each other',
  sayNoCheck: 'We see our role {value}',
  sayNoCheckNear: 'We see our word {value}',
  sayNoCheckValue: 'only once',

  /** {min}: the minimum number of players. */
  blockerMinPlayers: 'Tick at least {min} people who are playing today.',
  /** The list itself is shorter than that. */
  blockerAddNames: 'Add more names: you need at least {min}.',
  blockerNoModules: 'Choose at least one set.',
  blockerTooFewLocations: 'You need at least two locations. Add another set.',
  dealFailed: 'The deal didn’t work.',
  dealButton: 'Deal the roles',
  dealButtonNear: 'Deal the words',
  done: 'Done',

  modeSheetTitle: 'How we play',
  modeLabel: 'Game mode',
  modeWords: 'Clues',
  modeQuestions: 'Questions',
  modeWordsHint: 'In turn, everyone says one word about the location.',
  modeQuestionsHint: 'You ask each other questions about the location.',
  modeNear: 'Similar word',
  modeNearHint: 'Everyone has a word, but the spy’s is a little different. Not even the spy knows who it is.',
  extraRules: 'House rules',
  spyKnowsThemeLabel: 'Spy knows the set',
  spyKnowsThemeHint: 'Their card says which set the location is from.',
  spyKnowsThemeNeedsModules: 'Works with two or more sets.',
  spiesKnowEachOtherLabel: 'Spies know each other',
  spiesKnowEachOtherHint: 'Each spy sees the names of the others.',
  spiesKnowEachOtherNeedsSpies: 'Works with two or more spies.',
  allowRecheckLabel: 'Look at your role again',
  allowRecheckLabelNear: 'Look at your word again',
  allowRecheckHint: 'During the round. The phone tells everyone who it was.',

  spiesTitle: 'How many spies?',
  spiesAuto: 'Suggested: {n}',
  spiesManual: 'We decide',
  spiesStepperLabel: 'spies',
  /** {n}: players needed for two spies. */
  spiesTwoNeedPlayers: 'For two spies you need at least {n} players.',
  spiesRatio: 'Fewer than a third of the players can be spies.',

  /** Two clocks, one per mode. */
  timerTitleWords: 'Time for clues',
  timerTitleQuestions: 'Time for questions',
  timerLabel: 'Round length',
  noTimer: 'No timer',
  timerAuto: 'Suggested: {n}\u00a0min',
  timerOwn: 'Our own time',
  minutesStepperLabel: 'minutes',
  timerHintWords: 'Clues go round fast, so you can skip the timer.',
  timerHintQuestions: 'We suggest 6 minutes for four players, plus one for every two more.',

  modulesSheetTitle: 'Which sets?',
  /** {modules}: "2 sets"; {locations}: "48 locations". */
  modulesTotal: '{modules}, {locations}',
  nothingSelected: 'Nothing chosen',
  /** Under the sets line when they hold very few locations; {locations}: "5 locations". */
  fewLocations: 'Only {locations}: that’s easy for the spy.',
  searchPlaceholder: 'Set or location',
  deselectAll: 'Clear all',
  selectAll: 'Select all',
  nothingFound: 'Nothing found.',
  manageModules: 'Edit sets',
};
