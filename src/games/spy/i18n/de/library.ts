/** German UI text: spy.library. */
export const library = {
  /** «Sets» — the library list. */
  list: {
    title: 'Sets',
    searchPlaceholder: 'Set oder Ort',
    emptyTitle: 'Nichts gefunden',
    emptyText: 'Wir suchen in den Namen der Sets und Orte.',
    exportMine: 'Export',
    /** iPhone browsers only. */
    safariNote: 'Safari löscht deine Sets womöglich, wenn du das Spiel etwa 7 Tage nicht öffnest. Ein Export bewahrt sie.',
    /** Search hit in locations: "{matchPrefix} Flughafen, Apotheke{matchMore}"; the names are rendered between the two parts. */
    matchPrefix: 'Gefunden:',
    /** Appended after the listed names (note the leading space). */
    matchMore: ' und noch {count}',
    /** Row value when some built-in locations are switched off. */
    partialCount: '{active} von {total}',
    warnTooFew: 'Zu wenige Orte zum Spielen',
    warnAllOff: 'Alle Orte sind aus',
    warnEmpty: 'Noch keine Orte',
    /** Default name of a module created with «Set erstellen». */
    newModuleName: 'Neues Set',
    hiddenLink: 'Versteckte Sets ({count})',
    import: 'Import',
    create: 'Set erstellen',
    hiddenTitle: 'Versteckte Sets',
    hiddenHint: 'Sie tauchen weder bei den Sets noch in „Neues Spiel“ auf.',
    restore: 'Zurückholen',
    restored: '„{name}“ ist wieder bei den Sets',
  },

  /** Route spy/module when the module no longer exists. */
  module: {
    title: 'Set',
    goneTitle: 'Dieses Set gibt es nicht mehr',
    goneText: 'Vielleicht wurde es gerade gelöscht.',
    backToLibrary: 'Zu den Sets',
  },

  /** Read-only view of a built-in module. */
  builtin: {
    copyPartial: 'Nur {copied} von {total} kopiert: Für den Rest war kein Platz.',
    copyDone: 'Fertig: In deiner Kopie kannst du alles ändern.',
    hiddenToast: 'Das Set „{name}“ ist versteckt',
    hiddenNotice: 'Das Set ist versteckt: Es steht weder in der Liste noch in „Neues Spiel“.',
    restore: 'Zurückholen',
    allInGame: 'Alle {total} im Spiel',
    someInGame: '{active} von {total} im Spiel',
    enableAll: 'Alle einschalten',
    warnNone: 'Alle Orte sind aus, so kommt das Set nicht ins Spiel.',
    warnOne: 'Nur ein Ort ist an. Zum Spielen braucht es mindestens noch einen.',
    duplicate: 'Kopie erstellen',
    duplicateHint: 'In der Kopie kannst du alles ändern.',
    /** Same hint when some locations are switched off. */
    duplicateHintPartial: 'In der Kopie kannst du alles ändern. Ausgeschaltete Orte kommen nicht mit.',
    share: 'Teilen',
    hide: 'Set verstecken',
    hideHint: 'Zurückholen geht jederzeit: „Versteckte Sets“ ganz unten in der Liste.',
  },

  /** Editor of a user module. */
  editor: {
    title: 'Dein Set',
    share: 'Teilen',
    moreActions: 'Weitere Aktionen',
    noNewModuleCount: 'Mehr als {max} eigene Sets gehen nicht. Lösche welche, um ein neues zu erstellen.',
    noNewModuleTotal: 'In deinen Sets stecken schon {max} Orte, mehr geht nicht. Lösche welche, um ein neues Set zu erstellen.',
    nameLabel: 'Name',
    namePlaceholder: 'Zum Beispiel: Unser Dorf',
    nameClash: 'Den Namen gibt es schon. Gespeichert wird „{name}“.',
    nameEmpty: 'Ohne Namen geht es nicht, der alte bleibt.',
    descLabel: 'Beschreibung',
    descPlaceholder: 'Muss nicht sein: Worum geht’s?',
    /** {reason} is a full sentence explaining the limit. */
    restoreFailed: '„{text}“ ließ sich nicht zurückholen: {reason}',
    addDuplicate: 'Diesen Ort gibt es schon: „{text}“.',
    addedAs: 'Hinzugefügt als „{text}“.',
    addPlaceholder: 'Neuer Ort',
    add: 'Hinzufügen',
    editRow: '„{text}“ ändern',
    deleteRow: '„{text}“ löschen',
    rowDeleted: '„{text}“ ist gelöscht',
    rowDuplicate: 'Diesen Ort gibt es schon',
    empty: 'Noch ist hier nichts. Trag oben einen Ort nach dem anderen ein oder füg gleich eine fertige Liste ein.',
    emptyDropped: 'Das leere Set wurde nicht gespeichert.',
    alreadySorted: 'Ist schon sortiert.',
    sorted: 'Von A bis Z sortiert',
    moduleDeleted: 'Das Set „{name}“ ist gelöscht',
    pasteList: 'Liste einfügen',
    sortShort: 'A–Z',
    sortAria: 'Von A bis Z sortieren',
    sortMenu: 'A–Z sortieren',
    /** {count} is "40 Orte". */
    summaryAtMax: '{count}, mehr passt nicht ins Set',
    noteOne: 'Zum Spielen braucht es mindestens zwei Orte.',
    noteFew: 'Weniger als acht Orte: Da hat der Spion leichtes Spiel. Ergänze noch ein paar oder nimm beim Spielen weitere Sets dazu.',
    /** {max} is the number, {unit} the noun form for it ("Orte"). */
    totalFull: 'In deinen Sets stecken schon {max} {unit}, mehr geht nicht.',
    roomLeft: 'Freie Plätze in all deinen Sets: {count}.',
    menuTitle: 'Set',
    deleteModule: 'Set löschen',
    deleteTitle: 'Set „{name}“ löschen?',
    deleteConfirm: 'Löschen',
    deleteCancel: 'Behalten',
    /** {count} is "24 Orte". */
    deleteText: 'Inhalt: {count}. Nach dem Löschen kannst du es noch ein paar Sekunden lang zurückholen.',
  },

  /** «Liste einfügen» sheet. */
  paste: {
    title: 'Liste einfügen',
    punctOnly: 'Ein Name nur aus Satzzeichen geht nicht.',
    noRoomModule: 'Im Set sind schon {max} Orte, mehr geht nicht.',
    noRoomTotal: 'In deinen Sets stecken schon {max} Orte, mehr geht nicht. Lösche welche, um neue hinzuzufügen.',
    /** Toast after adding ("1 Ort hinzugefügt"). */
    added: { one: '{n} Ort hinzugefügt', other: '{n} Orte hinzugefügt' },
    /** {count} is "24 Orte". */
    replaced: 'Liste ersetzt: {count}',
    sepLine: 'Zeile',
    sepComma: 'Komma',
    /** Screen-reader name of the ";" option. */
    sepSemicolon: 'Semikolon',
    modeAdd: 'Ergänzen',
    modeReplace: 'Ersetzen',
    /** Stats line parts, joined with a comma. */
    statAdd: '{n} dazu',
    statReplace: 'Danach in der Liste: {n}',
    statDuplicates: 'doppelt: {n}',
    statBlanks: 'leer: {n}',
    statTooLong: 'zu lang: {n}',
    statOverflow: 'ohne Platz: {n}',
    applyAdd: 'Hinzufügen',
    applyAddCount: '{n} hinzufügen',
    applyReplace: 'Alle ersetzen',
    applyReplaceCount: 'Alle ersetzen ({n})',
    placeholder: 'Flughafen\nFreibad\nStrand',
    inputLabel: 'Liste der Orte',
    hint: 'Ein Ort pro Zeile. Nummern, Punkte und Anführungszeichen entfernen wir selbst.',
    separator: 'Trennzeichen',
    modeLabel: 'Was tun?',
    modeAria: 'Was soll mit der Liste passieren?',
    tooMuch: 'Das ist zu viel Text auf einmal. Füg ihn in Teilen ein.',
    tooLong: 'Zu lange Namen kürzen wir auf {max} Zeichen.',
    overflow: 'Alles passt nicht rein: höchstens {perModule} Orte pro Set und {total} in all deinen Sets zusammen.',
    /** {count} is "24 Orte". */
    replaceWarn: 'Die jetzige Liste ({count}) wird ersetzt.',
    more: 'und noch {n}',
  },

  /** «Sets importieren» sheet. */
  import: {
    title: 'Sets importieren',
    choiceBoth: 'Beide behalten',
    choiceReplace: 'Ersetzen',
    /** Name for a pasted text without a name header. */
    defaultName: 'Importiertes Set',
    tooBig: 'Die Datei hat mehr als 3\u00a0MB. Das sieht nicht nach Sets aus.',
    unreadable: 'Die Datei ließ sich nicht lesen. Versuch es noch mal oder füg unten den Text ein.',
    noFile: 'Keine Datei ausgewählt.',
    limitModules: 'Mehr als {max} eigene Sets gehen nicht. Gerade sind noch {room} frei.',
    limitLocations: 'Das passt nicht rein: Deine Sets fassen höchstens {max} Orte. Gerade sind noch {room} frei.',
    noRoom: 'Der Import hat nicht geklappt: kein Platz mehr.',
    importedPartial: '{done} von {total} importiert, für den Rest war kein Platz',
    /** {count} is "3 Sets". */
    imported: '{count} importiert',
    importButton: 'Importieren',
    importCount: '{n} importieren',
    pickFile: 'Datei wählen',
    otherFile: 'Andere Datei',
    or: 'oder Text einfügen',
    /** Example in the import text format: "# name", "> description", then locations. */
    placeholder: '# Weltall\n> Für alle, die gern nach oben schauen\nMars\nRaumstation',
    inputLabel: 'Text des Sets für den Import',
    /** {modules} is "3 Sets", {locations} is "87 Orte". */
    summary: 'Gefunden: {modules}, {locations}',
    sameContent: 'Genau dieses Set hast du schon, du kannst es weglassen.',
    sameName: 'Ein Set mit diesem Namen hast du schon.',
    choiceLabel: 'Was soll mit dem Set „{name}“ passieren?',
    builtinClash: 'So heißt schon ein mitgeliefertes Set. Dieses bekommt einen anderen Namen.',
  },

  /** «Teilen» / «Sets exportieren» sheet. */
  export: {
    titleOne: 'Set teilen',
    titleMany: 'Sets exportieren',
    /** Share title when exporting all user modules. */
    allTitle: 'Deine Sets',
    /** Base of the saved file name (all user modules). */
    allFileName: 'meine Sets',
    shareCopied: 'Teilen ging nicht, aber der Text ist kopiert. Füg ihn einfach in eine Nachricht ein.',
    shareFailed: 'Teilen ging nicht. Kopiere den Text von Hand.',
    copied: 'Text kopiert.',
    copyFailed: 'Kopieren ging nicht. Markiere den Text unten und kopiere ihn von Hand.',
    saved: 'Datei gespeichert.',
    saveFailed: 'Speichern hat nicht geklappt.',
    shareText: 'Text teilen',
    copyText: 'Text kopieren',
    saveFile: 'Datei speichern',
    hintOne: 'Schick den Text als Nachricht oder speichere die Datei. Auf dem anderen Handy öffnest du „Sets“, dann „Import“.',
    hintMany: 'Schick den Text mit allen Sets als Nachricht oder speichere die Datei. Auf dem anderen Handy öffnest du „Sets“, dann „Import“.',
    manualLabel: 'Text zum Kopieren',
    previewLabel: 'Vorschau',
    /** Under the preview: remaining lines. */
    moreLines: { one: 'und noch {n} Zeile', other: 'und noch {n} Zeilen' },
  },
  /** Module difficulty: how well-known its words are. */
  difficulty: {
    label: 'Schwierigkeit',
    easy: 'Leicht',
    medium: 'Mittel',
    hard: 'Schwer',
    unrated: 'Ohne',
    /** Screen-reader text of the three-bar mark. */
    aria: 'Schwierigkeit: {level}',
    /** Editor hint under the choice. */
    hint: '„Leicht“ kennen auch Kinder. Für „Schwer“ muss man sich etwas auskennen.',
  },
};
