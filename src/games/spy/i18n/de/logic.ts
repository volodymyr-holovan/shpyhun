/**
 * German UI text: spy.logic — text produced by the game logic and the store
 * (errors, role cards, default names, import problems).
 *
 * Not here on purpose: file-format tokens of the module export/import. They are part of the data format
 * and stay code constants in logic/modules.ts.
 */
export const logic = {
  errors: {
    /** {players} is tn('core.units.player', MAX_PLAYERS), e.g. "99 Spieler". */
    playerRange: 'Ihr braucht {min} bis {players}.',
    /** {players} is tn('core.units.player', MIN_PLAYERS), e.g. "3 Spieler". */
    tooFewPlayers: 'Ihr braucht mindestens {players}.',
    tooFewLocations: 'Zu wenige Orte: Nehmt Sets, die zusammen mindestens zwei haben.',
  },
  card: {
    /** Title of every spy card, with one spy or several. A location with this text is never dealt (logic/pool.ts). */
    spyTitle: 'Du bist Spion',
    /** The role's name on its own; also reserved (no location may be called this). */
    spyRole: 'Spion',
    /** Small line of every card: which set the location came from. */
    theme: 'Set „{theme}“',
    themeUnknown: 'Set unbekannt',
    /** «Ähnliches Wort»: the same small line on every card, the spy's included. */
    near: 'Jemand hat ein anderes Wort',
    /** Spy card, one other spy; {names} is the list of names. */
    anotherSpy: 'Noch ein Spion: {names}',
    /** Spy card, two or more other spies. */
    otherSpies: 'Die anderen Spione: {names}',
  },
  names: {
    untitledModule: 'Ohne Namen',
    newModule: 'Neues Set',
    importedModule: 'Importiertes Set',
    /** Appended to a duplicated module's name (leading space included). */
    copySuffix: ' (Kopie)',
  },
  /** Group titles of built-in modules, by content tag (data/builtin.ts). */
  tags: {
    places: 'Orte',
    animals: 'Tiere',
    countries: 'Länder und Städte',
    food: 'Essen',
    other: 'Querbeet',
    own: 'Deine Sets',
  },
  import: {
    tooLarge: 'Der Text ist zu lang: Höchstens eine Million Zeichen auf einmal.',
    empty: 'Hier ist nichts zum Importieren.',
    brokenJson: 'Das JSON ließ sich nicht lesen: Die Datei ist beschädigt oder kein Set.',
    noLocations: 'Kein einziger Ort gefunden. Schreib jeden Ort in eine eigene Zeile.',
    noModules: 'In der Datei ist kein Set mit Orten.',
    /** {modules} is tn('core.units.module', LIMITS.modules), e.g. "300 Sets". */
    truncated: 'Nur die ersten {modules} übernommen.',
    skipped: 'Einträge ohne Orte, übersprungen: {count}.',
    emptyModule: 'Das Set „{name}“ hat keine Orte, übersprungen.',
  },
};
