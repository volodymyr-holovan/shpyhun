/** English UI text of «Codenames» (namespace `codenames`). The teams are «Blue» and «Red», without an article. */
import { shell } from './shell';

export const codenames = {
  ...shell,

  /** A word of the board in a line of text. */
  quoted: '“{word}”',

  side: { blue: 'Blue', red: 'Red' },
  turn: { blue: 'Blue’s turn', red: 'Red’s turn' },
  score: 'Words left: Blue {blue}, Red {red}',

  home: {
    rules: 'Rules',
  },

  setup: {
    title: 'New game',
    sayFirst: '{value} starts',
    first: { any: 'A random team', blue: 'Blue', red: 'Red' },
    firstTitle: 'Who starts',
    firstHint: 'The team that starts has one word more.',
    sayTime: 'Each turn has {value}',
    noTime: 'no time limit',
    timeTitle: 'Time per turn',
    timeOff: 'No limit',
    timeHint: 'First for the captain, then the same for the team. When time is up, the app only gives a signal.',
    note: 'Split into two teams, each with a captain.',
    start: 'Start',
    done: 'Done',
  },

  cover: {
    blue: 'Blue captain',
    red: 'Red captain',
    hint: 'This is the key, for captains only.',
    open: 'Reveal the key',
    again: 'Reveal the key again',
  },

  key: {
    say: 'Say one word and a number.',
    count: 'For how many?',
    pass: 'Pass to the team',
    sub: { one: 'clue for {n} word', other: 'clue for {n} words' },
    subZero: 'any number of tries',
    back: 'Hide the key',
  },

  board: {
    count: { one: 'Clue for {n} word', other: 'Clue for {n} words' },
    zero: 'Clue for zero',
    tries: { one: '{n} try left', other: '{n} tries left' },
    endless: 'unlimited tries',
    looks: 'key again: {n}',
    open: 'Reveal',
    pick: 'Tap a word',
    stop: 'End turn',
    timeUp: 'Time’s up',
  },

  was: {
    blue: '{word}: a Blue word',
    red: '{word}: a Red word',
    nobody: '{word}: neutral',
    black: '{word}: the black word',
  },
  next: { blue: 'Next: Blue captain', red: 'Next: Red captain' },

  end: {
    blue: 'Blue wins',
    red: 'Red wins',
    all: { blue: 'All the Blue words are revealed.', red: 'All the Red words are revealed.' },
    black: { blue: 'Blue revealed the black word.', red: 'Red revealed the black word.' },
    less: { blue: 'Blue was ahead.', red: 'Red was ahead.' },
    again: 'Play again',
    setup: 'Options',
  },

  card: {
    blue: '{word}, Blue',
    red: '{word}, Red',
    nobody: '{word}, neutral',
    black: '{word}, black',
    opened: '{card}, revealed',
    pointed: '{card}. Pointing at it: {names}',
  },

  menu: {
    title: 'Game menu',
    peek: 'Show the key again',
    fresh: 'New words',
    freshTitle: 'Deal new words?',
    freshBody: 'This game ends, and the others start.',
  },

  online: {
    player: 'Player {n}',
    shareText: 'Room code for “Codenames”: {code}',
    needPlayers: 'You need {min} to {max} players online.',
    needTwo: 'Each team needs at least two people.',
    start: 'Start',
    captain: 'captain',
    empty: 'Nobody yet',
    me: 'My role',
    lead: 'Be the captain',
    makeLead: 'Make captain',
    to: { blue: 'Switch to Blue', red: 'Switch to Red' },
    move: { blue: 'Move to Blue', red: 'Move to Red' },
    rename: 'Change the name',
    mix: 'Shuffle the teams',
    coverHint: 'This is the key. Show your screen to nobody.',
    yours: 'Find one word for several of yours.',
    give: 'Give the clue',
    clueTitle: 'Clue',
    ask: 'One word',
    onBoard: 'That word is on the board.',
    mine: { blue: 'You’re on Blue', red: 'You’re on Red' },
    mineLed: { blue: 'You’re on Blue, captain: {name}', red: 'You’re on Red, captain: {name}' },
    turnOwn: 'Your team’s turn',
    turnTheirs: 'The other team’s turn',
    thinksOwn: 'Your captain is thinking',
    thinksTheirs: 'Their captain is thinking',
    waitOwn: 'Your team is guessing',
    waitTheirs: 'The others are guessing',
    thinks: { blue: 'Blue captain is thinking', red: 'Red captain is thinking' },
    wait: { blue: 'Blue is guessing', red: 'Red is guessing' },
    clues: 'All the clues',
    noCaptain: 'One team has no players left. The admin can end the game.',
    skip: 'Pass the turn',
    finish: 'End the game',
    finishTitle: 'End the game?',
    finishBody: 'You all go back to the room, and the words are lost.',
    toLobby: 'To the room',
  },

  rules: {
    title: 'Rules',
    sections: {
      gist: { h: 'What it’s about', p: 'There are twenty-five words on the board. Nine belong to the team that starts, eight to the other team, seven to nobody, and one is black. Only the two captains know which is which. The team whose words are all revealed first wins.' },
      clue: { h: 'The clue', p: 'The captain says one word and a number: how many words on the board it fits. For example, “animal, 3”. Words from the board and words with the same root are not allowed. The captain gives nothing else away, not even with a nod or a sigh.' },
      open: { h: 'The team', p: 'Talk it over out loud and reveal the words one by one: the first tap picks a word, the button reveals it. If it’s yours, you may go on, up to one word more than the captain said. You have to reveal at least one.' },
      wrong: { h: 'Mistakes', p: 'A neutral word ends your turn. So does a word of the other team, and it counts for them. Reveal the black word, and you lose at once.' },
      zero: { h: 'Zero', p: 'The number zero means “this fits none of our words”. Then you may reveal as many as you like.' },
      phone: { h: 'On one phone', p: 'The captains take turns with the phone: they look at the key, say the clue, set the number and give the phone to their team.' },
      online: { h: 'On several phones', p: 'The captain has the key on their own screen all the time, and everybody has the board. You see who is pointing at which word. Anybody from the team can reveal it.' },
    },
  },
};
