/**
 * What the menu and the game's own state say. The rest of the game's words come with its screens
 * (../index.ts), so the first page of the app stays light. tests/unit/texts.test.ts watches the border.
 */
export const shell = {
  title: 'Mafia',
  description: 'Stadt gegen Mafia. Nachts jagt die Mafia, tagsüber stimmt die Stadt ab.',
  setup: {
    /** With a no-break space. */
    defaultName: 'Nr.\u00a0{n}',
    tooFew: 'Ihr braucht mindestens {n} Spieler.',
    tooMany: 'Höchstens {n} Spieler.',
    startFailed: 'Das Austeilen hat nicht geklappt.',
  },
};
