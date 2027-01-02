/**
 * What the menu and the game's own state say. The rest of the game's words come with its screens
 * (../index.ts), so the first page of the app stays light. tests/unit/texts.test.ts watches the border.
 */
export const shell = {
  title: 'Bunker',
  description: 'The bunker has room for only half of you. Convince the others that they need you.',
  logic: {
    /** «Age and body»: «Woman, 34 years old, left-handed». */
    body: '{sex}, {age}, {detail}',
    sexM: 'Man',
    sexF: 'Woman',
    age: { one: 'year old', other: 'years old' },
    /** A seat number with a no-break space: «No. 7». */
    seat: 'No.\u00a0{seat}',
    /** «Mara, doctor». */
    withProfession: '{who}, {profession}',
    listSep: ', ',
    untitledModule: 'Untitled set',
  },
  modules: {
    base: 'Basic',
    adult: '16+',
  },
  setup: {
    tooFew: 'Tick at least {min} people who are playing today.',
    loading: 'Getting the cards…',
    dealFailed: 'The dossiers couldn’t be dealt.',
  },
};
