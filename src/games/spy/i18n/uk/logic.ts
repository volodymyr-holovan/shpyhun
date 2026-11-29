/**
 * Ukrainian UI text: spy.logic — text produced by the game logic and the store
 * (errors, role cards, default names, import problems).
 *
 * Not here on purpose: file-format tokens of the module export/import
 * ('# ', '> ', 'shpyhun-modules', the legacy 'Шпигун · модуль' / 'Назва:' / 'Опис:' header).
 * They are part of the data format and stay code constants in logic/modules.ts.
 */
export const logic = {
  errors: {
    /** {players} is tn('core.units.player', MAX_PLAYERS), e.g. "99 гравців". */
    playerRange: 'Потрібно від {min} до {players}.',
    /** {players} is tn('core.units.player', MIN_PLAYERS), e.g. "3 гравці". */
    tooFewPlayers: 'Потрібно щонайменше {players}.',
    tooFewLocations: 'Замало локацій: виберіть модулі, де разом щонайменше дві локації.',
  },
  card: {
    /** Title of every spy card. A location with this text is never dealt (logic/pool.ts). */
    spyTitle: 'Ти шпигун',
    /** The role's name on its own; also reserved (no location may be called this). */
    spyRole: 'Шпигун',
    /** Small line of every card; {theme} is the module name, or themeUnknown. */
    theme: 'Тема: {theme}',
    themeUnknown: 'невідома',
    /** Spy card, one other spy; {names} is the list of names. */
    anotherSpy: 'Ще один шпигун: {names}',
    /** Spy card, two or more other spies. */
    otherSpies: 'Інші шпигуни: {names}',
  },
  names: {
    /** Default player label; {n} is 1-based. */
    player: 'Гравець {n}',
    untitledModule: 'Без назви',
    newModule: 'Новий модуль',
    importedModule: 'Імпортований модуль',
    /** Appended to a duplicated module's name (leading space included). */
    copySuffix: ' (копія)',
  },
  /** Group titles of built-in modules, by content tag (data/builtin.ts). */
  tags: {
    places: 'Місця',
    animals: 'Тварини',
    countries: 'Країни й міста',
    food: 'Їжа',
    other: 'Різне',
    own: 'Ваші модулі',
  },
  import: {
    tooLarge: 'Текст завеликий: можна до мільйона знаків за раз.',
    empty: 'Порожньо — нема чого імпортувати.',
    brokenJson: 'Не вдалося прочитати JSON: файл пошкоджений або це не модуль.',
    noLocations: 'Не знайшлося жодної локації. Один рядок — одна локація.',
    noModules: 'У файлі не знайшлося жодного модуля з локаціями.',
    /** {modules} is tn('core.units.module', LIMITS.modules), e.g. "300 модулів". */
    truncated: 'Узято лише перші {modules}.',
    skipped: 'Пропущено записів без локацій: {count}.',
    emptyModule: 'Модуль «{name}» без локацій — пропущено.',
  },
};
