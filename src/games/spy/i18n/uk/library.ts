/** Ukrainian UI text: spy.library. */
export const library = {
  /** «Набори» — the library list. */
  list: {
    title: 'Набори',
    searchPlaceholder: 'Набір або локація',
    emptyTitle: 'Нічого не знайшлося',
    emptyText: 'Шукаємо за назвами наборів і локацій.',
    exportMine: 'Експорт',
    /** iPhone browsers only. */
    safariNote: 'Safari може стерти ваші набори, якщо не відкривати гру близько 7 днів. Експорт їх збереже.',
    /** Search hit in locations: "{matchPrefix} Аеропорт, Аптека{matchMore}"; the names are rendered between the two parts. */
    matchPrefix: 'Знайдено:',
    /** Appended after the listed names (note the leading space). */
    matchMore: ' та ще {count}',
    /** Row value when some built-in locations are switched off. */
    partialCount: '{active} із {total}',
    warnTooFew: 'Замало локацій для гри',
    warnAllOff: 'Усі локації вимкнено',
    warnEmpty: 'Поки без локацій',
    /** Default name of a module created with «Створити набір». */
    newModuleName: 'Новий набір',
    hiddenLink: 'Сховані набори ({count})',
    import: 'Імпорт',
    create: 'Створити набір',
    hiddenTitle: 'Сховані набори',
    hiddenHint: 'Їх не видно ні серед наборів, ні в «Новій грі».',
    restore: 'Повернути',
    restored: '«{name}» знову серед наборів',
  },

  /** Route spy/module when the module no longer exists. */
  module: {
    title: 'Набір',
    goneTitle: 'Цього набору вже немає',
    goneText: 'Можливо, його щойно видалили.',
    backToLibrary: 'До наборів',
  },

  /** Read-only view of a built-in module. */
  builtin: {
    copyPartial: 'Скопійовано лише {copied} із {total}: на решту забракло місця.',
    copyDone: 'Готово: це ваша копія, її можна змінювати.',
    hiddenToast: 'Набір «{name}» сховано',
    hiddenNotice: 'Набір сховано: його не видно ні в списку, ні в «Новій грі».',
    restore: 'Повернути',
    allInGame: 'Усі {total} у грі',
    someInGame: '{active} із {total} у грі',
    enableAll: 'Увімкнути всі',
    warnNone: 'Усі локації вимкнено, тож у гру цей набір не потрапить.',
    warnOne: 'Увімкнено лише одну локацію. Для гри потрібно ще хоча б одну.',
    duplicate: 'Створити копію',
    duplicateHint: 'У копії можна змінити все.',
    /** Same hint when some locations are switched off. */
    duplicateHintPartial: 'У копії можна змінити все. Вимкнені локації до неї не потраплять.',
    share: 'Поділитися',
    hide: 'Сховати набір',
    hideHint: 'Повернути можна будь-коли: «Сховані набори» внизу списку.',
  },

  /** Editor of a user module. */
  editor: {
    title: 'Ваш набір',
    share: 'Поділитися',
    moreActions: 'Ще дії',
    noNewModuleCount: 'Можна мати щонайбільше {max} власних наборів. Видаліть непотрібні, щоб створити новий.',
    noNewModuleTotal: 'У ваших наборах уже {max} локацій, більше не можна. Видаліть зайві, щоб створити новий.',
    nameLabel: 'Назва',
    namePlaceholder: 'Наприклад, Наша кухня',
    nameClash: 'Така назва вже є. Збережемо як «{name}».',
    nameEmpty: 'Без назви не можна, лишимо попередню.',
    descLabel: 'Опис',
    descPlaceholder: 'Необов’язково: про що цей набір',
    /** {reason} is a full sentence explaining the limit. */
    restoreFailed: 'Не вдалося повернути «{text}»: {reason}',
    addDuplicate: 'Така локація вже є: «{text}».',
    addedAs: 'Додано як «{text}».',
    addPlaceholder: 'Нова локація',
    add: 'Додати',
    editRow: 'Змінити «{text}»',
    deleteRow: 'Видалити «{text}»',
    rowDeleted: 'Видалено «{text}»',
    rowDuplicate: 'Така локація вже є',
    empty: 'Поки що порожньо. Додавайте локації по одній у поле вище або вставте готовий список.',
    emptyDropped: 'Порожній набір не збережено.',
    alreadySorted: 'Уже за абеткою.',
    sorted: 'Відсортовано за абеткою',
    moduleDeleted: 'Набір «{name}» видалено',
    pasteList: 'Вставити списком',
    sortShort: 'А–Я',
    sortAria: 'Сортувати за абеткою',
    sortMenu: 'Сортувати А–Я',
    /** {count} is "40 локацій". */
    summaryAtMax: '{count}, більше в набір не вміститься',
    noteOne: 'Для гри потрібно щонайменше дві локації.',
    noteFew: 'Менше восьми локацій: шпигуну буде легко. Додайте ще або грайте разом з іншими наборами.',
    /** {max} is the number, {unit} the noun form for it ("локацій"). */
    totalFull: 'У ваших наборах уже {max} {unit}, більше не можна.',
    roomLeft: 'Вільних місць на всі ваші набори: {count}.',
    menuTitle: 'Набір',
    deleteModule: 'Видалити набір',
    deleteTitle: 'Видалити набір «{name}»?',
    deleteConfirm: 'Видалити',
    deleteCancel: 'Не видаляти',
    /** {count} is "24 локації". */
    deleteText: 'У ньому {count}. Ще кілька секунд після видалення його можна буде повернути.',
  },

  /** «Вставити списком» sheet. */
  paste: {
    title: 'Вставити списком',
    punctOnly: 'Назва з самих розділових знаків не підійде.',
    noRoomModule: 'У наборі вже {max} локацій, більше не можна.',
    noRoomTotal: 'У ваших наборах уже {max} локацій, більше не можна. Видаліть зайві, щоб додати нові.',
    /** Toast after adding: accusative ("Додано 1 локацію", "Додано 5 локацій"). */
    added: { one: 'Додано {n} локацію', few: 'Додано {n} локації', many: 'Додано {n} локацій', other: 'Додано {n} локації' },
    /** {count} is "24 локації". */
    replaced: 'Список замінено: {count}',
    sepLine: 'Рядок',
    sepComma: 'Кома',
    /** Screen-reader name of the ";" option. */
    sepSemicolon: 'Крапка з комою',
    modeAdd: 'Додати',
    modeReplace: 'Замінити все',
    /** Stats line parts, joined with a comma. */
    statAdd: 'Додати {n}',
    statReplace: 'У списку буде {n}',
    statDuplicates: 'повторів: {n}',
    statBlanks: 'порожніх: {n}',
    statTooLong: 'задовгих: {n}',
    statOverflow: 'не вмістяться: {n}',
    applyAdd: 'Додати',
    applyAddCount: 'Додати {n}',
    applyReplace: 'Замінити все',
    applyReplaceCount: 'Замінити все ({n})',
    placeholder: 'Аеропорт\nБанк\nПляж',
    inputLabel: 'Список локацій',
    hint: 'Один рядок — одна локація. Номери, маркери й лапки приберемо самі.',
    separator: 'Роздільник',
    modeLabel: 'Що зробити',
    modeAria: 'Що зробити зі списком',
    tooMuch: 'Забагато тексту за один раз. Вставте частинами.',
    tooLong: 'Задовгі назви обріжемо до {max} символів.',
    overflow: 'Усе не вміститься: щонайбільше {perModule} локацій в одному наборі й {total} в усіх ваших разом.',
    /** {count} is "24 локації". */
    replaceWarn: 'Наявний список ({count}) буде замінено.',
    more: 'і ще {n}',
  },

  /** «Імпорт наборів» sheet. */
  import: {
    title: 'Імпорт наборів',
    choiceBoth: 'Зберегти обидва',
    choiceReplace: 'Замінити',
    /** Name for a pasted text without a name header. */
    defaultName: 'Імпортований набір',
    tooBig: 'Файл завеликий: можна до 3 МБ. Схоже, це не файл наборів.',
    unreadable: 'Не вдалося прочитати файл. Спробуйте ще раз або вставте текст нижче.',
    noFile: 'Файл не вибрано.',
    limitModules: 'Можна мати щонайбільше {max} власних наборів. Зараз вільно {room}.',
    limitLocations: 'Не вміститься: у ваших наборах може бути щонайбільше {max} локацій. Зараз вільно {room}.',
    noRoom: 'Не вдалося імпортувати: забракло місця.',
    importedPartial: 'Імпортовано {done} із {total}, на решту забракло місця',
    /** {count} is "3 набори". */
    imported: 'Імпортовано {count}',
    importButton: 'Імпортувати',
    importCount: 'Імпортувати {n}',
    pickFile: 'Вибрати файл',
    otherFile: 'Інший файл',
    or: 'або вставте текст',
    /** Example in the import text format: "# name", "> description", then locations. */
    placeholder: '# Космос\n> Для тих, хто дивиться вгору\nМарс\nОрбітальна станція',
    inputLabel: 'Текст набору для імпорту',
    /** {modules} is "3 набори", {locations} is "87 локацій". */
    summary: 'Знайдено {modules}, {locations}',
    sameContent: 'Такий самий набір у вас уже є, можна пропустити.',
    sameName: 'У вас уже є набір з такою назвою.',
    choiceLabel: 'Що зробити з набором «{name}»',
    builtinClash: 'Так само називається вбудований набір. Цей збережемо під іншою назвою.',
  },

  /** «Поділитися» / «Експорт наборів» sheet. */
  export: {
    titleOne: 'Поділитися набором',
    titleMany: 'Експорт наборів',
    /** Share title when exporting all user modules. */
    allTitle: 'Ваші набори',
    /** Base of the saved file name (all user modules). */
    allFileName: 'мої набори',
    shareCopied: 'Поділитися не вийшло, але текст скопійовано. Вставте його в месенджер.',
    shareFailed: 'Не вдалося поділитися. Скопіюйте текст вручну.',
    copied: 'Текст скопійовано.',
    copyFailed: 'Не вдалося скопіювати. Виділіть текст нижче й скопіюйте вручну.',
    saved: 'Файл збережено.',
    saveFailed: 'Не вдалося зберегти файл.',
    shareText: 'Поділитися текстом',
    copyText: 'Скопіювати текст',
    saveFile: 'Зберегти файл',
    hintOne: 'Надішліть текст у месенджері або збережіть файл. На іншому телефоні відкрийте «Набори», тоді «Імпорт».',
    hintMany: 'Надішліть текст з усіма наборами в месенджері або збережіть файл. На іншому телефоні відкрийте «Набори», тоді «Імпорт».',
    manualLabel: 'Текст для копіювання',
    previewLabel: 'Попередній перегляд',
    /** Under the preview: remaining lines. */
    moreLines: { one: 'і ще {n} рядок', few: 'і ще {n} рядки', many: 'і ще {n} рядків', other: 'і ще {n} рядки' },
  },
  /** Module difficulty: how well-known its words are. */
  difficulty: {
    label: 'Складність',
    easy: 'Легкий',
    medium: 'Середній',
    hard: 'Складний',
    unrated: 'Не вказано',
    /** Screen-reader text of the three-bar mark. */
    aria: 'Складність: {level}',
    /** Editor hint under the choice. */
    hint: 'Легкий знають і діти. Для складного треба щось знати.',
  },
};
