/**
 * What the menu and the game's own state say. The rest of the game's words come with its screens
 * (../index.ts), so the first page of the app stays light. tests/unit/texts.test.ts watches the border.
 */
export const shell = {
  title: 'Bunker',
  description: 'Im Bunker ist nur Platz für die Hälfte. Überzeugt die anderen, dass ihr mitmüsst.',
  logic: {
    /** «Zur Person»: «Frau, 34 Jahre, Adleraugen». */
    body: '{sex}, {age}, {detail}',
    sexM: 'Mann',
    sexF: 'Frau',
    age: { one: 'Jahr', other: 'Jahre' },
    /** A seat number with a no-break space: «Nr. 7». */
    seat: 'Nr.\u00a0{seat}',
    /** «Mara, Ärztin». */
    withProfession: '{who}, {profession}',
    listSep: ', ',
    untitledModule: 'Set ohne Namen',
  },
  modules: {
    base: 'Basis',
    adult: 'Ab 16',
  },
  setup: {
    tooFew: 'Hakt mindestens {min} Leute an, die heute mitspielen.',
    loading: 'Karten werden geholt …',
    dealFailed: 'Das Austeilen hat nicht geklappt.',
  },
};
