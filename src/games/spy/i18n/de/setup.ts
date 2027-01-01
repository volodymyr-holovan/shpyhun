/**
 * German UI text: spy.setup. The setup is said: one short clause to a line, {value} is the part
 * that can be changed (underlined), and the whole line opens its sheet.
 */
export const setup = {
  title: 'Neues Spiel',

  /** «Wir suchen einen Spion». */
  saySpies: 'Wir suchen {value}',
  spies1: 'einen Spion',
  spies2: 'zwei Spione',
  spies3: 'drei Spione',
  spies4: 'vier Spione',
  sayWords: 'Wir geben {value}',
  sayWordsValue: 'Stichworte',
  sayQuestions: 'Wir stellen {value}',
  sayQuestionsValue: 'Fragen',
  /** «Ähnliches Wort»; {value}. */
  sayNear: 'Der Spion hat {value}',
  sayNearMany: 'Die Spione haben {value}',
  sayNearValue: 'ein ähnliches Wort',
  sayNoTimer: 'Die Runde läuft {value}',
  sayNoTimerValue: 'ohne Timer',
  /** {value}: "6 Minuten". */
  sayTimer: 'Die Runde dauert {value}',
  /** {value}: "„Klassiker“", "„Klassiker“, „Süßkram“", "„Klassiker“, „Süßkram“ und noch 2". */
  saySet: 'Wir nehmen das Set {value}',
  saySets: 'Wir nehmen die Sets {value}',
  sayNoSets: 'Das Set {value}',
  sayNoSetsValue: 'fehlt noch',
  setsJoin: ', ',
  setsMore: '{names} und noch {n}',
  setName: '„{name}“',
  sayNoNames: 'Wir spielen {value}',
  sayNoNamesValue: 'ohne Namen',
  /** {value}: "Mara, Jonas und noch 4". */
  sayNames: 'Es spielen {value}',
  /** The same with one name in the list. */
  sayOneName: 'Es spielt {value}',
  /** Changed rules, each on its own line, so nothing is on silently. */
  sayTheme: 'Der Spion {value}',
  sayThemeValue: 'kennt das Set',
  sayKnow: 'Die Spione {value}',
  sayKnowValue: 'kennen sich',
  sayNoCheck: 'Die Rolle {value}',
  sayNoCheckNear: 'Das Wort {value}',
  sayNoCheckValue: 'sehen wir nur einmal',

  /** {min}: the minimum number of players. */
  blockerMinPlayers: 'Hakt mindestens {min} Leute an, die heute mitspielen.',
  /** The list itself is shorter than that. */
  blockerAddNames: 'Tragt noch Namen ein: Ihr braucht mindestens {min}.',
  blockerNoModules: 'Nehmt mindestens ein Set.',
  blockerTooFewLocations: 'Ihr braucht mindestens zwei Orte. Nehmt noch ein Set dazu.',
  dealFailed: 'Austeilen hat nicht geklappt.',
  dealButton: 'Austeilen',
  dealButtonNear: 'Wörter austeilen',
  done: 'Fertig',

  modeSheetTitle: 'So spielen wir',
  modeLabel: 'Spielart',
  modeWords: 'Stichworte',
  modeQuestions: 'Fragen',
  modeWordsHint: 'Reihum nennt jeder ein Wort, das zum Ort passt.',
  modeQuestionsHint: 'Ihr stellt euch gegenseitig Fragen zum Ort.',
  modeNear: 'Ähnliches Wort',
  modeNearHint: 'Alle haben ein Wort, nur das vom Spion ist etwas anders. Wer es ist, weiß nicht mal er selbst.',
  extraRules: 'Hausregeln',
  spyKnowsThemeLabel: 'Spion kennt das Set',
  spyKnowsThemeHint: 'Auf seiner Karte steht, aus welchem Set der Ort ist.',
  spyKnowsThemeNeedsModules: 'Gilt erst ab zwei Sets.',
  spiesKnowEachOtherLabel: 'Spione kennen sich',
  spiesKnowEachOtherHint: 'Jeder Spion sieht die Namen der anderen.',
  spiesKnowEachOtherNeedsSpies: 'Gilt erst ab zwei Spionen.',
  allowRecheckLabel: 'Rolle noch mal ansehen',
  allowRecheckLabelNear: 'Wort noch mal ansehen',
  allowRecheckHint: 'Mitten in der Runde. Das Handy verrät allen, wer es war.',

  spiesTitle: 'Wie viele Spione?',
  spiesAuto: 'Üblich: {n}',
  spiesManual: 'Selbst festlegen',
  spiesStepperLabel: 'Spione',
  /** {n}: players needed for two spies. */
  spiesTwoNeedPlayers: 'Zwei Spione gehen erst ab {n} Spielern.',
  spiesRatio: 'Weniger als ein Drittel der Spieler dürfen Spione sein.',

  /** Two clocks, one per mode. */
  timerTitleWords: 'Zeit für Stichworte',
  timerTitleQuestions: 'Zeit für Fragen',
  timerLabel: 'Dauer der Runde',
  noTimer: 'Ohne Timer',
  timerAuto: 'Üblich: {n}\u00a0Min.',
  timerOwn: 'Eigene Zeit',
  minutesStepperLabel: 'Minuten',
  timerHintWords: 'Reihum geht es flott, da geht es auch ohne Timer.',
  timerHintQuestions: 'Wir empfehlen zu viert 6 Minuten, plus eine für je zwei weitere Spieler.',

  modulesSheetTitle: 'Welche Sets?',
  /** {modules}: "2 Sets"; {locations}: "48 Orte". */
  modulesTotal: '{modules}, {locations}',
  nothingSelected: 'Nichts ausgewählt',
  /** Under the sets line when they hold very few locations; {locations}: "5 Orte". */
  fewLocations: 'Nur {locations}: Da hat der Spion leichtes Spiel.',
  searchPlaceholder: 'Set oder Ort',
  deselectAll: 'Alle abwählen',
  selectAll: 'Alle nehmen',
  nothingFound: 'Nichts gefunden.',
  manageModules: 'Sets bearbeiten',
};
