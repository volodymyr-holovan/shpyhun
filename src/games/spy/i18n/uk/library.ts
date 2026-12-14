/** Ukrainian UI text: spy.library. */
export const library = {
  /** «Модулі» — the library list. */
  list: {
    title: 'Модулі',
    searchPlaceholder: 'Модуль або локація',
    emptyTitle: 'Нічого не знайшлося',
    emptyText: 'Шукаємо за назвами модулів і локацій.',
    exportMine: 'Експорт',
    /** iPhone browsers only. */
    safariNote: 'Safari може стерти ваші модулі, якщо не відкривати гру близько 7 днів. Експорт їх збереже.',
    /** Search hit in locations: "{matchPrefix} Аеропорт, Аптека{matchMore}"; the names are rendered between the two parts. */
    matchPrefix: 'Знайдено:',
    /** Appended after the listed names (note the leading space). */
    matchMore: ' та ще {count}',
    /** Row value when some built-in locations are switched off. */
    partialCount: '{active} з {total}',
    warnTooFew: 'Замало локацій для гри',
    warnAllOff: 'Усі локації вимкнено',
    warnEmpty: 'Поки без локацій',
    /** Default name of a module created with «Створити модуль». */
    newModuleName: 'Новий модуль',
    hiddenLink: 'Сховані модулі ({count})',
    import: 'Імпорт',
    create: 'Створити модуль',
    hiddenTitle: 'Сховані модулі',
    hiddenHint: 'Їх не видно ні в бібліотеці, ні в «Новій грі».',
    restore: 'Повернути',
    restored: '«{name}» знову в бібліотеці',
  },

  /** Route spy/module when the module no longer exists. */
  module: {
    title: 'Модуль',
    goneTitle: 'Цього модуля вже немає',
    goneText: 'Можливо, його щойно видалили.',
    backToLibrary: 'До бібліотеки',
  },

  /** Read-only view of a built-in module. */
  builtin: {
    copyPartial: 'Скопійовано лише {copied} з {total}: на решту забракло місця.',
    copyDone: 'Готово: це ваша копія, її можна змінювати.',
    hiddenToast: 'Модуль «{name}» сховано',
    /** {tag} is the group name (Місця, Тварини, …). */
    kicker: 'Вбудований модуль · {tag}',
    hiddenNotice: 'Модуль сховано: його немає ні в бібліотеці, ні в «Новій грі».',
    restore: 'Повернути',
    allInGame: 'Усі {total} у грі',
    someInGame: '{active} з {total} у грі',
    enableAll: 'Увімкнути всі',
    warnNone: 'Усі локації вимкнено — у гру цей модуль не потрапить.',
    warnOne: 'Увімкнено лише одну локацію — самого цього модуля для гри не вистачить.',
    duplicate: 'Створити копію',
    duplicateHint: 'Вбудований модуль змінити не можна, а копію — як завгодно.',
    /** Same hint when some locations are switched off. */
    duplicateHintPartial: 'Вбудований модуль змінити не можна, а копію — як завгодно. Вимкнені локації в копію не потраплять.',
    share: 'Поділитися',
    hide: 'Сховати модуль',
    hideHint: 'Повернути його можна будь-коли: «Сховані модулі» внизу бібліотеки.',
  },

  /** Editor of a user module. */
  editor: {
    title: 'Ваш модуль',
    share: 'Поділитися',
    moreActions: 'Ще дії',
    noNewModuleCount: 'Можна мати щонайбільше {max} власних модулів. Видаліть непотрібні, щоб створити новий.',
    noNewModuleTotal: 'У ваших модулях разом уже {max} локацій — це максимум. Видаліть зайві, щоб створити новий.',
    nameLabel: 'Назва',
    namePlaceholder: 'Наприклад, Наша кухня',
    nameClash: 'Така назва вже є — збережемо як «{name}».',
    nameEmpty: 'Без назви не можна — лишимо попередню.',
    descLabel: 'Опис',
    descPlaceholder: 'Необов’язково: про що цей модуль',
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
    emptyDropped: 'Порожній модуль не збережено.',
    alreadySorted: 'Уже за абеткою.',
    sorted: 'Відсортовано за абеткою',
    moduleDeleted: 'Модуль «{name}» видалено',
    pasteList: 'Вставити списком',
    sortShort: 'А–Я',
    sortAria: 'Сортувати за абеткою',
    sortMenu: 'Сортувати А–Я',
    /** {count} is "40 локацій". */
    summaryAtMax: '{count} — це максимум для модуля',
    noteOne: 'Для гри потрібно щонайменше дві локації.',
    noteFew: 'Поки що менше восьми — шпигуну буде легко вгадати. Додайте ще або грайте разом з іншими модулями.',
    /** {max} is the number, {unit} the noun form for it ("локацій"). */
    totalFull: 'У ваших модулях разом уже {max} {unit} — це максимум.',
    roomLeft: 'Вільних місць на всі ваші модулі: {count}.',
    menuTitle: 'Модуль',
    deleteModule: 'Видалити модуль',
    deleteTitle: 'Видалити модуль «{name}»?',
    deleteConfirm: 'Видалити',
    deleteCancel: 'Не видаляти',
    /** {count} is "24 локації". */
    deleteText: 'У ньому {count}. Ще кілька секунд після видалення його можна буде повернути.',
  },

  /** «Вставити списком» sheet. */
  paste: {
    title: 'Вставити списком',
    punctOnly: 'Назва з самих розділових знаків не підійде.',
    noRoomModule: 'У модулі вже {max} локацій — це максимум.',
    noRoomTotal: 'У ваших модулях разом уже {max} локацій — це максимум. Видаліть зайві, щоб додати нові.',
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
    /** Stats line parts, joined with " · ". */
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
    tooMuch: 'Забагато тексту за один раз — вставте частинами.',
    tooLong: 'Задовгі назви обріжемо до {max} символів.',
    overflow: 'Усе не вміститься: щонайбільше {perModule} локацій в одному модулі й {total} — у всіх ваших разом.',
    /** {count} is "24 локації". */
    replaceWarn: 'Наявний список ({count}) буде замінено.',
    more: 'і ще {n}',
  },

  /** «Імпорт модулів» sheet. */
  import: {
    title: 'Імпорт модулів',
    choiceBoth: 'Зберегти обидва',
    choiceReplace: 'Замінити',
    /** Name for a pasted text without a name header. */
    defaultName: 'Імпортований модуль',
    tooBig: 'Файл завеликий: можна до 3 МБ. Схоже, це не файл модулів.',
    unreadable: 'Не вдалося прочитати файл. Спробуйте ще раз або вставте текст нижче.',
    noFile: 'Файл не вибрано.',
    limitModules: 'Можна мати щонайбільше {max} власних модулів — можна додати ще {room}.',
    limitLocations: 'Не вміститься: у ваших модулях разом може бути щонайбільше {max} локацій — можна додати ще {room}.',
    noRoom: 'Не вдалося імпортувати: забракло місця.',
    importedPartial: 'Імпортовано {done} з {total} — на решту забракло місця',
    /** {count} is "3 модулі". */
    imported: 'Імпортовано {count}',
    importButton: 'Імпортувати',
    importCount: 'Імпортувати {n}',
    pickFile: 'Вибрати файл',
    otherFile: 'Інший файл',
    or: 'або вставте текст',
    /** Example in the import text format: "# name", "> description", then locations. */
    placeholder: '# Космос\n> Для тих, хто дивиться вгору\nМарс\nОрбітальна станція',
    inputLabel: 'Текст модуля для імпорту',
    /** {modules} is "3 модулі", {locations} is "87 локацій". */
    summary: 'Знайдено: {modules} · {locations}',
    sameContent: 'Такий самий модуль у вас уже є — можна пропустити.',
    sameName: 'У вас уже є модуль з такою назвою.',
    choiceLabel: 'Що зробити з модулем «{name}»',
    builtinClash: 'Так само називається вбудований модуль — цей збережемо під іншою назвою.',
  },

  /** «Поділитися» / «Експорт модулів» sheet. */
  export: {
    titleOne: 'Поділитися модулем',
    titleMany: 'Експорт модулів',
    /** Share title when exporting all user modules. */
    allTitle: 'Ваші модулі',
    /** Base of the saved file name (all user modules). */
    allFileName: 'мої модулі',
    shareCopied: 'Поділитися не вийшло, тож ми скопіювали текст — вставте його в месенджер.',
    shareFailed: 'Не вдалося поділитися. Скопіюйте текст вручну.',
    copied: 'Текст скопійовано.',
    copyFailed: 'Не вдалося скопіювати. Виділіть текст нижче й скопіюйте вручну.',
    saved: 'Файл збережено.',
    saveFailed: 'Не вдалося зберегти файл.',
    shareText: 'Поділитися текстом',
    copyText: 'Скопіювати текст',
    saveFile: 'Зберегти файл',
    hintOne: 'Текст можна надіслати в месенджер, а файл — зберегти. На іншому телефоні: «Модулі» → «Імпорт».',
    hintMany: 'Текст з усіма модулями можна надіслати в месенджер, а файл — зберегти. На іншому телефоні: «Модулі» → «Імпорт».',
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
    hint: 'Легкий — слова знає кожен, навіть діти. Складний — потрібні певні знання.',
  },
};
