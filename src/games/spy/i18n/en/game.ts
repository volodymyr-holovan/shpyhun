/** English UI text: spy.game. */
export const game = {
  /** Shown when the game screen is opened with no game in progress. */
  ended: 'Game over',
  toHome: 'Back to start',
  menu: 'Game menu',

  /** Leave dialog (back button or the ⋯ menu during the deal or the round). */
  leave: {
    dealTitle: 'Stop the deal?',
    roundTitle: 'Stop the round?',
    dealText: 'Did somebody see another player’s role? Deal again for a new location and new spies.',
    roundText: 'Deal again for a new location and new spies.',
    dealTextNear: 'Did somebody see another player’s word? Deal again for new words and new spies.',
    roundTextNear: 'Deal again for new words and new spies.',
    continue: 'Keep playing',
    redeal: 'Deal again',
    /** Opens the list of players; dealing again follows from there. */
    people: 'Change players',
    quit: 'Leave the game',
    redealt: 'Dealing again from the first player.',
    redealFailed: 'Dealing again didn’t work.',
  },

  /** Passing the phone round: one card per player (the rest of the words: core.deal). */
  deal: {
    /** The card was seen, then hidden (app left, back button, a minute untouched, reload). */
    hintHidden: 'Your role is hidden. If you reveal it again, everyone will find out later.',
    hintHiddenNear: 'Your word is hidden. If you reveal it again, everyone will find out later.',
    /** The quiet button of the hidden state: look again (counted publicly). */
    again: 'Look again',
    passAria: 'Hide the role and pass it on. Next: {name}',
    hideAria: 'Hide the role and put the phone on the table',
    passAriaNear: 'Hide the word and pass it on. Next: {name}',
    hideAriaNear: 'Hide the word and put the phone on the table',
  },

  round: {
    /** Followed by the starting player's name, on its own line. */
    starterWords: 'First to speak',
    starterQuestions: 'First to ask',
    ruleWords: 'Take turns: one word about the location.',
    ruleNear: 'Take turns: one word about your word.',
    ruleQuestions: 'Whoever answered asks next, but not the person who just asked them.',
    /** The clock waits for this tap. */
    startClock: 'Start the timer',
    clockLabel: 'Round time',
    timeUpTitle: 'Time’s up',
    pause: 'Pause',
    resume: 'Resume',
    addMinute: '+1\u00a0min',
    addMinuteAria: 'Add a minute',
    /** The app was in the background for a while: the clock stands where it was left. */
    awayNote: 'The clock stopped while you were away.',
    awayResume: 'Go on from {time}',
    awayCount: 'Count the break: {time} left',
    awayOver: 'Count the break: time’s up',
    /** {list}: auditItem entries joined with auditSeparator. */
    auditOpens: 'Looked again during the deal: {list}',
    auditChecks: 'Second look at a role: {list}',
    auditChecksNear: 'Second look at a word: {list}',
    auditItem: '{name} ×{count}',
    /** One look: the name alone. */
    auditOnce: '{name}',
    auditSeparator: ', ',
    locations: 'Locations',
    myRole: 'My role',
    myWord: 'My word',
    vote: 'Vote',
    locationsTitle: 'Possible locations',
    /** Under the title: one of these was dealt. */
    locationsNote: 'It’s one of these.',
    searchLocation: 'Find a location',
    nothingFound: 'Nothing found.',
    recheckTitle: 'Whose role?',
    recheckTitleNear: 'Whose word?',
  },

  /** The end: the two answers lie closed, anyone turns them over in any order. */
  vote: {
    title: 'One, two, three: who’s the spy?',
    titleMany: 'One, two, three: who are the spies?',
    /** Under the title. */
    pointAll: 'Everyone points at the same time.',
    spy: 'Spy',
    spies: 'Spies',
    place: 'Location',
    /** «Similar word»: what everybody but the spy had. */
    word: 'The others’ word',
    /** After «Spy»: the word the spy had. */
    withWord: 'with the word “{word}”',
    openSpy: 'Reveal the spy',
    openPlace: 'Reveal the location',
    openWord: 'Reveal the others’ word',
    /** The spy is open, the location still closed. */
    canGuess: 'Well, spy, what’s the location?',
    canGuessMany: 'Well, spies, what’s the location?',
    canGuessNear: 'Well, spy, what’s their word?',
    canGuessNearMany: 'Well, spies, what’s their word?',
    /** The location is open first (the spy named it), the spy still closed. */
    placeFirst: 'So who’s the spy?',
    back: 'Keep talking',
  },

  reveal: {
    /** {name} of the set the location came from. */
    fromSet: 'from the set “{name}”',
    again: 'New round',
    againFailed: 'The new round didn’t start.',
    people: 'Players',
    /** Back to the setup screen. */
    setup: 'Options',
  },

  card: {
    hintSpy: 'Don’t let it show. Listen and guess what it’s all about.',
    hintCivilian: 'Everyone but the spy knows it. Speak in hints.',
    /** Under «Someone’s word is different». */
    hintNear: 'Maybe it’s yours. Speak in hints.',
    /** The cover's primary action (a tap). */
    open: 'Reveal my role',
    openNear: 'Reveal my word',
  },
};
