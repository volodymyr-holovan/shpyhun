/** English UI text the games of making things up have in common (namespace `bluff`). */
export const bluff = {
  points: { one: '{n} point', other: '{n} points' },
  /** What a turn has brought, beside a name. */
  plus: '+{n}',

  write: {
    open: 'Write',
    again: 'Continue',
    /** On the cover. */
    hint: 'Everyone else, look away.',
    pass: 'Pass it on',
    passSub: 'next: {name}',
    passAria: 'Hide and pass it on. Next: {name}',
    lastSub: 'then we read aloud',
  },

  read: {
    title: 'Read them aloud',
    vote: 'Vote',
  },

  vote: {
    /** {name} of the one who is asked. */
    title: 'Which one, {name}?',
    all: 'Everyone has voted',
    back: 'Back',
    open: 'Reveal',
    /** Screen reader: a line of the list. */
    line: '{n}. {text}',
  },

  open: {
    /** Who voted for it: the answer to «Which one, Mara?». */
    believed: 'Votes: {names}',
    whose: 'Who made this up?',
    /** {names}: one author or two. */
    by: '{names}',
    nobody: 'No votes',
    rest: 'Fooled nobody',
    next: 'Next',
    score: 'To the points',
  },

  score: {
    title: 'Points',
    /** Screen reader: a line of the table. */
    line: '{name}: {points}, {plus} now',
  },

  end: {
    winner: '{name} wins',
    draw: 'A tie: {names}',
    again: 'Play again',
    people: 'Players',
    setup: 'Options',
  },

  menu: {
    title: 'Game menu',
    skip: 'Skip this turn',
    finish: 'End the game',
    /** After a change of players. */
    restart: 'Start a new game',
  },

  online: {
    needPlayers: 'You need {min} to {max} players online.',
    start: 'Start',
    give: 'Done',
    ready: '{n} of {total} ready',
    go: 'Stop waiting',
    /** Over the button with the number of the chosen one. */
    choose: 'My vote: {n}',
    /** Beside one's own line. */
    mine: 'yours',
    chosen: 'Your vote: {n}',
    finishTitle: 'End the game?',
    toLobby: 'To the room',
    toLobbyTitle: 'End the game?',
  },
};
