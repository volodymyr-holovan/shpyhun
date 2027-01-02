/** English UI text of «17%» (namespace `balderdash`). */
import { shell } from './shell';

export const balderdash = {
  ...shell,

  count: 'Word {n}\u00a0of\u00a0{total}',

  home: {
    rules: 'Rules',
  },

  setup: {
    title: 'New game',
    sayTotal: 'We play with {value}',
    words: { one: '{n} word', other: '{n} words' },
    totalTitle: 'How many words?',
    totalHint: 'Everybody makes up a meaning for each word.',
    start: 'Start',
    done: 'Done',
  },

  word: {
    ask: 'Does anybody know it? Then take another.',
    swap: 'Another word',
    swapped: 'Here’s another one.',
    start: 'Make it up',
  },

  write: {
    field: 'What is it?',
  },

  open: {
    other: 'Belongs to “{word}”',
    real: 'The truth',
  },

  score: {
    next: 'Next word',
  },

  menu: {
    swapTitle: 'Take another word?',
    swapBody: 'All the meanings will be lost.',
  },

  online: {
    player: 'Player {n}',
    shareText: 'Room code for “17%”: {code}',
    cover: 'Make up what it means.',
    know: 'I know it',
    which: 'Which is real?',
    pick: 'Pick a meaning',
    finishBody: 'You’ll see the points. You can’t go on after that.',
    toLobbyBody: 'Words and points are lost, but everybody stays in the room.',
  },

  rules: {
    title: 'Rules',
    sections: {
      gist: {
        h: 'What it’s about',
        p: 'Everybody sees a rare word that nobody knows. Each of you makes up a meaning, and one meaning is real, from a dictionary. Which one is it?',
      },
      write: {
        h: 'Make it up',
        p: 'Keep it short and dry, like a dictionary. If anybody knows the word, take another one.',
      },
      vote: {
        h: 'The vote',
        p: 'Read all the meanings out loud. On three, everybody shows their number with their fingers, and one of you types in the answers.',
      },
      points: {
        h: 'Points',
        p: 'For the real meaning: 2 points. For everybody who believed yours: 1 point. Voting for your own gets you nothing.',
      },
      few: {
        h: 'A small group',
        p: 'There are always at least five meanings on the table. If there are only three of you, the app adds real meanings of other words.',
      },
      online: {
        h: 'On several phones',
        p: 'Everybody writes and votes at the same time, each on their own phone. Your own meaning is marked, and you can’t vote for it.',
      },
    },
  },
};
