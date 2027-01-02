/**
 * What the menu and the game's own state say. The rest of the game's words come with its screens
 * (../index.ts), so the first page of the app stays light. tests/unit/texts.test.ts watches the border.
 */
export const shell = {
  title: 'Mafia',
  description: 'The town against the mafia. At night the mafia hunts, by day the town votes.',
  setup: {
    /** With a no-break space. */
    defaultName: 'No.\u00a0{n}',
    tooFew: 'You need at least {n} players.',
    tooMany: 'At most {n} players.',
    startFailed: 'The roles couldn’t be dealt.',
  },
};
