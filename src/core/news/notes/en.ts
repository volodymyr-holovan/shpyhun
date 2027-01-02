import type { Note } from './types';

export const notes: readonly Note[] = [
  {
    version: '1.13.50',
    title: 'Test version: English',
    lines: [
      'Nine games have English words, sets and cards, and the host in “Mafia” speaks English aloud.',
      'You can change the language in the settings.',
      'Is something wrong? Tell us with “Feedback” in the settings.',
    ],
  },
  {
    version: '1.13.0',
    title: 'See which team you are in',
    lines: [
      'Codenames in a room: the whole phone has the color of your team, and the line above the board says whose turn it is.',
      'Alias marks your team with “yours”, and “Odd Artist Out” has “you” next to your name.',
      'New room codes have no 0, 1 or 8, which look like letters. Old codes still work.',
      '“Reset everything” works only after you type a word.',
      'Long names on the cards no longer run into the drawing.',
      'Got a tester code? Enter it in the settings and see new features first.',
    ],
  },
  {
    version: '1.12.0',
    title: 'German',
    pages: [
      {
        scene: 'dots',
        title: 'The app now speaks German',
        text: 'Nine games have German words, sets and cards, and the host in “Mafia” speaks German aloud.',
      },
      {
        scene: 'course',
        title: 'What was and what comes next',
        text: 'The strip at the top shows the last rounds and the next ones. Swipe it, or tap it to see the whole game. The covered card lists all the players too.',
      },
      {
        scene: 'phone',
        title: 'The phone gives nothing away',
        text: 'In Just One the phone goes straight to the guesser after the last hint. The app takes out words that are the same by itself.',
      },
      {
        scene: 'short',
        title: 'Shorter games',
        text: '“Bunker” and Just One have fewer rounds. Longer games are on the page “New game”. Want to stop early? “End and see the result” names the winners.',
      },
      {
        scene: 'room',
        title: 'Into a room from the menu',
        text: 'Tap “Room” at the top and type the code: the right game opens by itself. It is also the way back if you dropped out.',
      },
      {
        scene: 'say',
        title: 'Tell us what’s wrong',
        text: 'Tell us about a game or report a bug, with a screenshot or a video if you like. “Feedback” is in the settings and in the menu of every game.',
      },
    ],
    lines: [
      '“New game” asks whether you have one phone or one each.',
      'The menu has become light.',
      'In Codenames and “Odd Artist Out”, a game in a room can be ended early too.',
      'When a person hosts “Mafia”, their night screen starts out covered.',
      '“Bunker” now has three rounds for a group of any size, and you can choose five.',
      'The settings now show what is new in every version.',
    ],
  },
  {
    version: '1.11.0',
    title: '“Fib House”',
    lines: ['A new game, only in Ukrainian so far: a true fact with a gap. Everybody makes up a lie, then looks for the truth.', 'On tablets and small phones the words in the menu no longer touch the pictures.'],
  },
  {
    version: '1.10.1',
    title: '“17%” has its own name',
    lines: ['The game with the made-up meanings is now called “17%”. Saved games are still there.'],
  },
  {
    version: '1.10.0',
    title: 'Three new games',
    lines: [
      'Just One: everybody but one knows the word and writes a hint. Hints that are the same go out.',
      'Codenames: 25 words, two teams, two captains and one black word.',
      '“17%”: make up a meaning for a rare word and find the real one.',
      '“Back” takes you to where you were.',
      'If a room is full, you are told at once.',
    ],
  },
  {
    version: '1.9.0',
    title: '“Broken Telephone” and the search',
    lines: [
      'A new game: one draws, the next describes it, the third draws the description. In the end you see what has become of it.',
      'The search for games understands typing mistakes and descriptions.',
      'Favourite games, the last ones played and a choice by the number of players.',
      'Whoever comes back to a room gets their old place.',
    ],
  },
  {
    version: '1.8.0',
    title: 'Every game in a room',
    lines: [
      'Alias, “Odd Artist Out” and “Similar word” can now be played with a phone for each player too.',
      'The code of the room is always in the corner.',
      'Lost the connection? The same name and the same code take you back to your place.',
      'The screen no longer flickers in battery saver mode.',
    ],
  },
  {
    version: '1.7.0',
    title: '“Odd Artist Out”',
    lines: [
      'A new game: everybody draws the same thing, one line each, and one of you doesn’t know what it is.',
      '“Similar word” in “Spy”: not even the spy knows who the spy is.',
      '“Hat game” in Alias: the same words three times, harder each time.',
      'Words in Alias come back only after all the others have had their turn.',
    ],
  },
  {
    version: '1.6.1',
    title: 'Shorter codes',
    lines: ['The code of a room has five characters, for example A7K3M.', 'Links to rooms can open in the app.', 'The screen no longer jumps after typing.'],
  },
  {
    version: '1.6.0',
    title: 'A new look and Alias',
    lines: [
      'Every game has its colour and its animal cut out of paper.',
      'A new game, Alias: teams explain words against the clock.',
      'A real finale in “Spy”: everybody points at once, then the phone reveals the spy and the location.',
      'An accidental double tap no longer opens somebody else’s card.',
    ],
  },
  {
    version: '1.5.0',
    title: '“Bunker”',
    lines: ['A new game: who deserves a place in the bunker?', '“Mafia” in a room: your role and your night on your own phone.'],
  },
  {
    version: '1.4.0',
    title: 'Playing with several phones',
    lines: ['“Spy” in a room with a code and a vote.', 'Roles open with a simple tap.'],
  },
  {
    version: '1.3.0',
    title: '“Mafia”',
    lines: ['The second game, and a menu of games.', '13 roles, each with a portrait of its own.', 'The phone leads you through the night and says everything aloud.'],
  },
  {
    version: '1.2.0',
    title: 'After the first real games',
    lines: ['Your role stays open until you tap “Pass it on”.', 'Nothing hides under the camera any more.', 'Sets have a level of difficulty.'],
  },
  {
    version: '1.1.0',
    title: 'Updates',
    lines: ['The app now tells you about a new version.'],
  },
];
