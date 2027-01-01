/** German UI text: spy.game. */
export const game = {
  /** Shown when the game screen is opened with no game in progress. */
  ended: 'Spiel beendet',
  toHome: 'Zum Start',
  menu: 'Spielmenü',

  /** Leave dialog (back button or the ⋯ menu during the deal or the round). */
  leave: {
    dealTitle: 'Austeilen abbrechen?',
    roundTitle: 'Runde abbrechen?',
    dealText: 'Hat jemand eine fremde Rolle gesehen? Dann teilt neu aus: Ort und Spione werden neu ausgelost.',
    roundText: 'Neu austeilen heißt: neuer Ort, neue Spione.',
    dealTextNear: 'Hat jemand ein fremdes Wort gesehen? Dann teilt neu aus: Wörter und Spione werden neu ausgelost.',
    roundTextNear: 'Neu austeilen heißt: neue Wörter, neue Spione.',
    continue: 'Weiterspielen',
    redeal: 'Neu austeilen',
    /** Opens the list of players; dealing again follows from there. */
    people: 'Spieler ändern',
    quit: 'Spiel verlassen',
    redealt: 'Wir teilen neu aus, wieder von vorn.',
    redealFailed: 'Neu austeilen ging nicht.',
  },

  /** Passing the phone round: one card per player (the rest of the words: core.deal). */
  deal: {
    /** The card was seen, then hidden (app left, back button, a minute untouched, reload). */
    hintHidden: 'Deine Rolle ist verdeckt. Deckst du sie noch mal auf, erfahren es später alle.',
    hintHiddenNear: 'Dein Wort ist verdeckt. Deckst du es noch mal auf, erfahren es später alle.',
    /** The quiet button of the hidden state: look again (counted publicly). */
    again: 'Noch mal schauen',
    passAria: 'Rolle verdecken und weitergeben an {name}',
    hideAria: 'Rolle verdecken und Handy auf den Tisch legen',
    passAriaNear: 'Wort verdecken und weitergeben an {name}',
    hideAriaNear: 'Wort verdecken und Handy auf den Tisch legen',
  },

  round: {
    /** Followed by the starting player's name, on its own line. */
    starterWords: 'Es beginnt',
    starterQuestions: 'Die erste Frage stellt',
    ruleWords: 'Ein Wort zum Ort, dann reihum weiter.',
    ruleNear: 'Ein Wort zu deinem Wort, dann reihum.',
    ruleQuestions: 'Wer geantwortet hat, fragt als Nächstes. Direkt zurückfragen gilt nicht.',
    /** The clock waits for this tap. */
    startClock: 'Timer starten',
    clockLabel: 'Rundenzeit',
    timeUpTitle: 'Die Zeit ist um',
    pause: 'Pause',
    resume: 'Weiter',
    addMinute: '+1\u00a0Min.',
    addMinuteAria: 'Eine Minute dazugeben',
    /** The app was in the background for a while: the clock stands where it was left. */
    awayNote: 'Solange ihr weg wart, stand die Uhr.',
    awayResume: 'Weiter mit {time}',
    awayCount: 'Pause mitzählen: noch {time}',
    awayOver: 'Pause mitzählen: Zeit um',
    /** {list}: core.deal.audit… */
    auditOpens: 'Beim Austeilen noch mal geschaut: {list}',
    auditChecks: 'Rolle noch mal angesehen: {list}',
    auditChecksNear: 'Wort noch mal angesehen: {list}',
    auditItem: '{name} ×{count}',
    /** One look: the name alone. */
    auditOnce: '{name}',
    auditSeparator: ', ',
    locations: 'Orte',
    myRole: 'Meine Rolle',
    myWord: 'Mein Wort',
    vote: 'Abstimmen',
    locationsTitle: 'Orte dieser Runde',
    /** Under the title: one of these was dealt. */
    locationsNote: 'Einer davon ist es.',
    searchLocation: 'Ort suchen',
    nothingFound: 'Nichts gefunden.',
    recheckTitle: 'Wessen Rolle?',
    recheckTitleNear: 'Wessen Wort?',
  },

  /** The end: the two answers lie closed, anyone turns them over in any order. */
  vote: {
    title: 'Auf drei: Wer ist der Spion?',
    titleMany: 'Auf drei: Wer sind die Spione?',
    /** Under the title. */
    pointAll: 'Zeigt alle gleichzeitig auf jemanden.',
    spy: 'Spion',
    spies: 'Spione',
    place: 'Ort',
    /** «Ähnliches Wort»: what everybody but the spy had. */
    word: 'Wort der anderen',
    /** After «Spion»: the word the spy had. */
    withWord: 'mit dem Wort „{word}“',
    openSpy: 'Spion aufdecken',
    openPlace: 'Ort aufdecken',
    openWord: 'Wort der anderen aufdecken',
    /** The spy is open, the location still closed. */
    canGuess: 'Na, Spion, welcher Ort ist es?',
    canGuessMany: 'Na, Spione, welcher Ort ist es?',
    canGuessNear: 'Na, Spion, was haben die anderen?',
    canGuessNearMany: 'Na, Spione, was haben die anderen?',
    /** The location is open first (the spy named it), the spy still closed. */
    placeFirst: 'Und wer ist der Spion?',
    back: 'Wir reden noch',
  },

  reveal: {
    /** {name} of the set the location came from. */
    fromSet: 'aus dem Set „{name}“',
    again: 'Neue Runde',
    againFailed: 'Die neue Runde startet nicht.',
    people: 'Mitspieler',
    /** Back to the setup screen. */
    setup: 'Optionen',
  },

  card: {
    hintSpy: 'Lass dir nichts anmerken. Hör zu und errate, wovon alle reden.',
    hintCivilian: 'Das wissen alle außer dem Spion. Deute nur an.',
    hintNear: 'Vielleicht ja du. Deute nur an.',
    /** The cover's primary action (a tap). */
    open: 'Rolle aufdecken',
    openNear: 'Wort aufdecken',
  },
};
