/** English UI text: spy.library. */
export const library = {
  /** «Sets» — the library list. */
  list: {
    title: 'Sets',
    searchPlaceholder: 'Set or location',
    emptyTitle: 'Nothing found',
    emptyText: 'We search the names of sets and locations.',
    exportMine: 'Export',
    /** iPhone browsers only. */
    safariNote: 'Safari may delete your sets if you don’t open the game for about 7 days. An export keeps them safe.',
    /** Search hit in locations: "{matchPrefix} Airport, Aquarium{matchMore}"; the names are rendered between the two parts. */
    matchPrefix: 'Found:',
    /** Appended after the listed names (note the leading space). */
    matchMore: ' and {count} more',
    /** Row value when some built-in locations are switched off. */
    partialCount: '{active} of {total}',
    warnTooFew: 'Not enough locations to play',
    warnAllOff: 'All locations are off',
    warnEmpty: 'No locations yet',
    /** Default name of a module created with «Create a set». */
    newModuleName: 'New set',
    hiddenLink: 'Hidden sets ({count})',
    import: 'Import',
    create: 'Create a set',
    hiddenTitle: 'Hidden sets',
    hiddenHint: 'You won’t see them among the sets or in “New game”.',
    restore: 'Bring back',
    restored: '“{name}” is back among the sets',
  },

  /** Route spy/module when the module no longer exists. */
  module: {
    title: 'Set',
    goneTitle: 'This set no longer exists',
    goneText: 'Maybe it has just been deleted.',
    backToLibrary: 'To the sets',
  },

  /** Read-only view of a built-in module. */
  builtin: {
    copyPartial: 'Only {copied} of {total} copied: there was no room for the rest.',
    copyDone: 'Done: this is your copy, change what you like.',
    hiddenToast: 'The set “{name}” is hidden',
    hiddenNotice: 'This set is hidden: it isn’t in the list or in “New game”.',
    restore: 'Bring back',
    allInGame: 'All {total} in play',
    someInGame: '{active} of {total} in play',
    enableAll: 'Turn all on',
    warnNone: 'All locations are off, so this set can’t be dealt.',
    warnOne: 'Only one location is on. You need at least one more to play.',
    duplicate: 'Make a copy',
    duplicateHint: 'You can change everything in a copy.',
    /** Same hint when some locations are switched off. */
    duplicateHintPartial: 'You can change everything in a copy. Locations that are off stay out.',
    share: 'Share',
    hide: 'Hide the set',
    hideHint: 'You can always bring it back: “Hidden sets” at the bottom of the list.',
  },

  /** Editor of a user module. */
  editor: {
    title: 'Your set',
    share: 'Share',
    moreActions: 'More actions',
    noNewModuleCount: 'You can have {max} sets of your own at most. Delete some to create a new one.',
    noNewModuleTotal: 'Your sets already have {max} locations, and that’s the limit. Delete some to create a new set.',
    nameLabel: 'Name',
    namePlaceholder: 'For example: Our school',
    nameClash: 'This name is taken. We’ll save it as “{name}”.',
    nameEmpty: 'A set needs a name, so the old one stays.',
    descLabel: 'Description',
    descPlaceholder: 'Optional: what is it about?',
    /** {reason} is a full sentence explaining the limit. */
    restoreFailed: 'Couldn’t bring back “{text}”: {reason}',
    addDuplicate: 'Already in the set: “{text}”.',
    addedAs: 'Added as “{text}”.',
    addPlaceholder: 'New location',
    add: 'Add',
    editRow: 'Change “{text}”',
    deleteRow: 'Delete “{text}”',
    rowDeleted: '“{text}” deleted',
    rowDuplicate: 'Already in the set',
    empty: 'Nothing here yet. Add locations one by one in the field above, or paste a ready-made list.',
    emptyDropped: 'The empty set wasn’t saved.',
    alreadySorted: 'Already sorted.',
    sorted: 'Sorted from A to Z',
    moduleDeleted: 'The set “{name}” is deleted',
    pasteList: 'Paste a list',
    sortShort: 'A–Z',
    sortAria: 'Sort from A to Z',
    sortMenu: 'Sort A–Z',
    /** {count} is "40 locations". */
    summaryAtMax: '{count}, the set is full',
    noteOne: 'You need at least two locations to play.',
    noteFew: 'Fewer than eight locations: that’s easy for the spy. Add some more or play together with other sets.',
    /** {max} is the number, {unit} the noun form for it ("locations"). */
    totalFull: 'Your sets already have {max} {unit}, and that’s the limit.',
    roomLeft: 'Room left in all your sets: {count}.',
    menuTitle: 'Set',
    deleteModule: 'Delete the set',
    deleteTitle: 'Delete the set “{name}”?',
    deleteConfirm: 'Delete',
    deleteCancel: 'Keep it',
    /** {count} is "24 locations". */
    deleteText: 'It has {count}. After that you’ll have a few seconds to bring it back.',
  },

  /** «Paste a list» sheet. */
  paste: {
    title: 'Paste a list',
    punctOnly: 'A name needs at least one letter or digit.',
    noRoomModule: 'This set is full: {max} locations is the limit.',
    noRoomTotal: 'Your sets already have {max} locations, and that’s the limit. Delete some to add new ones.',
    /** Toast after adding. */
    added: { one: '{n} location added', other: '{n} locations added' },
    /** {count} is "24 locations". */
    replaced: 'List replaced: {count}',
    sepLine: 'Line',
    sepComma: 'Comma',
    /** Screen-reader name of the ";" option. */
    sepSemicolon: 'Semicolon',
    modeAdd: 'Add',
    modeReplace: 'Replace all',
    /** Stats line parts, joined with a comma. */
    statAdd: 'To add: {n}',
    statReplace: 'New list: {n}',
    statDuplicates: 'repeated: {n}',
    statBlanks: 'empty: {n}',
    statTooLong: 'too long: {n}',
    statOverflow: 'no room for: {n}',
    applyAdd: 'Add',
    applyAddCount: 'Add {n}',
    applyReplace: 'Replace all',
    applyReplaceCount: 'Replace all ({n})',
    placeholder: 'Airport\nBakery\nBeach',
    inputLabel: 'List of locations',
    hint: 'One location per line. We’ll remove numbers, bullets and quotation marks.',
    separator: 'Separator',
    modeLabel: 'What to do',
    modeAria: 'What to do with the list',
    tooMuch: 'That’s too much text at once. Paste it in parts.',
    tooLong: 'We’ll cut long names to {max} characters.',
    overflow: 'It won’t all fit: {perModule} locations at most in one set and {total} in all your sets together.',
    /** {count} is "24 locations". */
    replaceWarn: 'This replaces your list ({count}).',
    more: 'and {n} more',
  },

  /** «Import sets» sheet. */
  import: {
    title: 'Import sets',
    choiceBoth: 'Keep both',
    choiceReplace: 'Replace',
    /** Name for a pasted text without a name header. */
    defaultName: 'Imported set',
    tooBig: 'The file is over 3\u00a0MB. That doesn’t look like sets.',
    unreadable: 'The file couldn’t be read. Try again or paste the text below.',
    noFile: 'No file chosen.',
    limitModules: 'You can have {max} sets of your own at most. Room left now: {room}.',
    limitLocations: 'It won’t fit: your sets can have {max} locations at most. Room left now: {room}.',
    noRoom: 'The import didn’t work: there is no room left.',
    importedPartial: '{done} of {total} imported, there was no room for the rest',
    /** {count} is "3 sets". */
    imported: '{count} imported',
    importButton: 'Import',
    importCount: 'Import {n}',
    pickFile: 'Choose a file',
    otherFile: 'Another file',
    or: 'or paste text',
    /** Example in the import text format: "# name", "> description", then locations. */
    placeholder: '# Space\n> For everyone who likes to look up\nMars\nSpace station',
    inputLabel: 'Text of the set to import',
    /** {modules} is "3 sets", {locations} is "87 locations". */
    summary: 'Found: {modules}, {locations}',
    sameContent: 'You already have exactly this set, so you can skip it.',
    sameName: 'You already have a set with this name.',
    choiceLabel: 'What to do with the set “{name}”',
    builtinClash: 'A built-in set has the same name. We’ll save this one under another name.',
  },

  /** «Share» / «Export sets» sheet. */
  export: {
    titleOne: 'Share the set',
    titleMany: 'Export sets',
    /** Share title when exporting all user modules. */
    allTitle: 'Your sets',
    /** Base of the saved file name (all user modules). */
    allFileName: 'my sets',
    shareCopied: 'Sharing didn’t work, but the text is copied. Paste it into a message.',
    shareFailed: 'Sharing didn’t work. Copy the text by hand.',
    copied: 'Text copied.',
    copyFailed: 'Copying didn’t work. Select the text below and copy it by hand.',
    saved: 'File saved.',
    saveFailed: 'The file couldn’t be saved.',
    shareText: 'Share the text',
    copyText: 'Copy the text',
    saveFile: 'Save the file',
    hintOne: 'Send the text as a message or save the file. On the other phone, open “Sets”, then “Import”.',
    hintMany: 'Send the text with all the sets as a message or save the file. On the other phone, open “Sets”, then “Import”.',
    manualLabel: 'Text to copy',
    previewLabel: 'Preview',
    /** Under the preview: remaining lines. */
    moreLines: { one: 'and {n} more line', other: 'and {n} more lines' },
  },
  /** Module difficulty: how well-known its words are. */
  difficulty: {
    label: 'Difficulty',
    easy: 'Easy',
    medium: 'Medium',
    hard: 'Hard',
    unrated: 'Not set',
    /** Screen-reader text of the three-bar mark. */
    aria: 'Difficulty: {level}',
    /** Editor hint under the choice. */
    hint: 'Children know the easy ones too. Hard ones take some knowledge.',
  },
};
