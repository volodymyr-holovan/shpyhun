/**
 * English UI text: spy.logic — text produced by the game logic and the store
 * (errors, role cards, default names, import problems).
 *
 * Not here on purpose: file-format tokens of the module export/import. They are part of the data format
 * and stay code constants in logic/modules.ts.
 */
export const logic = {
  errors: {
    /** {players} is tn('core.units.player', MAX_PLAYERS), e.g. "99 players". */
    playerRange: 'You need {min} to {players}.',
    /** {players} is tn('core.units.player', MIN_PLAYERS), e.g. "3 players". */
    tooFewPlayers: 'You need at least {players}.',
    tooFewLocations: 'Too few locations: choose sets with at least two in total.',
  },
  card: {
    /** Title of every spy card, with one spy or several. A location with this text is never dealt (logic/pool.ts). */
    spyTitle: 'You’re a spy',
    /** The role's name on its own; also reserved (no location may be called this). */
    spyRole: 'Spy',
    /** Small line of every card: which set the location came from. */
    theme: 'Set: “{theme}”',
    themeUnknown: 'Unknown set',
    /** «Similar word»: the same small line on every card, the spy's included. */
    near: 'Someone’s word is different',
    /** Spy card, one other spy; {names} is the list of names. */
    anotherSpy: 'The other spy: {names}',
    /** Spy card, two or more other spies. */
    otherSpies: 'The other spies: {names}',
  },
  names: {
    untitledModule: 'Untitled',
    newModule: 'New set',
    importedModule: 'Imported set',
    /** Appended to a duplicated module's name (leading space included). */
    copySuffix: ' (copy)',
  },
  /** Group titles of built-in modules, by content tag (data/builtin.ts). */
  tags: {
    places: 'Places',
    animals: 'Animals',
    countries: 'Countries and cities',
    food: 'Food',
    other: 'All sorts',
    own: 'Your sets',
  },
  import: {
    tooLarge: 'The text is too long: a million characters at most.',
    empty: 'There is nothing to import here.',
    brokenJson: 'The JSON couldn’t be read: the file is damaged or isn’t a set.',
    noLocations: 'No locations found. Write each one on its own line.',
    noModules: 'There is no set with locations in this file.',
    /** {modules} is tn('core.units.module', LIMITS.modules), e.g. "300 sets". */
    truncated: 'Only the first {modules} were taken.',
    skipped: 'Entries without locations, skipped: {count}.',
    emptyModule: 'The set “{name}” has no locations: skipped.',
  },
};
