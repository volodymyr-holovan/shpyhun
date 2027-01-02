/** English UI text of «Just One» (namespace `justone`). Hints that are alike are «doubles». */
import { shell } from './shell';

export const justone = {
  ...shell,

  count: 'Word {n}\u00a0of\u00a0{total}',

  home: {
    rules: 'Rules',
  },

  setup: {
    title: 'New game',
    sayTotal: 'We guess {value}',
    words: { one: '{n} word', other: '{n} words' },
    totalTitle: 'How many words?',
    totalHint: 'Somebody else guesses each time.',
    start: 'Start',
    done: 'Done',
  },

  write: {
    open: 'See the word',
    again: 'Continue',
    hint: '{name} has to guess. Everybody else, look away.',
    ask: 'A hint in one word',
    askSecond: 'And another one',
    forWhom: '{name} guesses',
    swap: 'Another word',
    swapped: 'Here’s another one.',
    pass: 'Pass it on',
    passSub: 'next: {name}',
    passAria: 'Hide and pass it on. Next: {name}',
    lastSub: '{name} guesses',
  },

  check: {
    all: 'All together',
    hint: '{name} is guessing and looks away.',
    open: 'Reveal the hints',
    title: 'Doubles out',
    titleNone: 'No doubles',
    how: 'Tap a hint to take it out.',
    out: '{text}: out',
    show: 'Hide the word',
    showSub: '{name} guesses',
    showAria: 'Hide the word and show the hints. {name} guesses',
  },

  guess: {
    title: '{name} guesses',
    out: { one: '{n} hint is out', other: '{n} hints are out' },
    nothing: 'All the hints are out',
    pass: 'Pass',
    open: 'Show the word',
  },

  answer: {
    was: 'The word was',
    won: 'Guessed',
    wrong: 'Not guessed',
    passed: 'Passed: word lost',
    lost: 'Wrong: the next word is lost too',
    next: 'Next',
  },

  end: {
    score: '{won}\u00a0of\u00a0{total}',
    title: 'Guessed',
    again: 'Play again',
    people: 'Players',
    setup: 'Options',
    gone: 'Word lost',
    bridge: 'Guessed {won}, lost {lost}, still to come {left}',
  },

  menu: {
    title: 'Game menu',
    swap: 'Another word for all',
    skip: 'Without my hint',
    undo: 'Correct the last word',
    finish: 'End the game',
    restart: 'Start a new game',
  },

  online: {
    player: 'Player {n}',
    shareText: 'Room code for “Just One”: {code}',
    needPlayers: 'You need {min} to {max} players online.',
    start: 'Start',
    cover: 'Write a hint',
    youGuess: 'You’re guessing',
    youWait: 'Wait until everybody has written a hint.',
    checking: 'The others are removing doubles.',
    ready: '{n} of {total} ready',
    go: 'Stop waiting',
    show: 'Done, {name} guesses',
    sayIt: 'Say your guess aloud',
    finish: 'Done',
    swapTitle: 'Take another word?',
    swapBody: 'The hints you wrote will be gone.',
    skipGuesser: 'Someone else guesses',
    finishTitle: 'End the game?',
    finishBody: 'You’ll see the score. You can’t go on after that.',
    toLobby: 'To the room',
    toLobbyTitle: 'End the game?',
    toLobbyBody: 'Words and score are lost, but everybody stays in the room.',
  },

  rules: {
    title: 'Rules',
    sections: {
      gist: {
        h: 'What it’s about',
        p: 'Everybody but one knows the word. They each write a hint, and that one player has to guess. You play together: all of you against the words.',
      },
      hint: {
        h: 'The hint',
        p: 'One word. Not the word itself, no part of it, no word with the same root, no translation.',
      },
      alike: {
        h: 'Same hint? Out',
        p: 'Before the guess, the hints are compared. The same words and their forms, such as “star” and “stars”, all go out. So write something that nobody next to you will think of.',
      },
      check: {
        h: 'Doubles',
        p: 'The app takes out the doubles itself, and the phone goes straight to the one who guesses. In a room, the writers look through all the hints first and decide for themselves: tap a hint to take it out or bring it back.',
      },
      guess: {
        h: 'The guess',
        p: 'One try, out loud. Guessed: the word is yours. Pass: the word is lost. Wrong: this word is lost, and the next one too.',
      },
      three: {
        h: 'Three players',
        p: 'Everybody writes two hints, or there’s too little to go on.',
      },
      online: {
        h: 'On several phones',
        p: 'Everybody writes at the same time, each on their own phone. You check the hints together, and the one who guesses sees only what is left.',
      },
    },
  },
};
