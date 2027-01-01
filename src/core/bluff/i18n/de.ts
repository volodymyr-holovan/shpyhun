/** German UI text the games of making things up have in common (namespace `bluff`). */
export const bluff = {
  points: { one: '{n} Punkt', other: '{n} Punkte' },
  /** What a turn has brought, beside a name. */
  plus: '+{n}',

  write: {
    open: 'Schreiben',
    again: 'Weiter',
    /** On the cover. */
    hint: 'Alle anderen schauen weg.',
    pass: 'Weitergeben',
    passSub: 'an {name}',
    passAria: 'Verdecken und weitergeben an {name}',
    lastSub: 'dann wird vorgelesen',
  },

  read: {
    title: 'Laut vorlesen',
    vote: 'Abstimmen',
  },

  vote: {
    /** {name} of the one who is asked. */
    title: 'Was glaubt {name}?',
    all: 'Alle haben getippt',
    back: 'Zurück',
    open: 'Auflösen',
    /** Screen reader: a line of the list. */
    line: '{n}. {text}',
  },

  open: {
    /** Who voted for it: the answer to «Was glaubt Mara?». */
    believed: 'Dafür: {names}',
    whose: 'Wer hat’s erfunden?',
    /** {names}: one author or two. */
    by: '{names}',
    nobody: 'Dafür: niemand',
    rest: 'Darauf ist keiner reingefallen',
    next: 'Weiter',
    score: 'Zu den Punkten',
  },

  score: {
    title: 'Punkte',
    /** Screen reader: a line of the table. */
    line: '{name}: {points}, gerade {plus}',
  },

  end: {
    winner: '{name} gewinnt',
    draw: 'Unentschieden: {names}',
    again: 'Noch mal',
    people: 'Mitspieler',
    setup: 'Optionen',
  },

  menu: {
    title: 'Spielmenü',
    skip: 'Zug überspringen',
    finish: 'Spiel beenden',
    /** After a change of players. */
    restart: 'Neues Spiel starten',
  },

  online: {
    needPlayers: 'Es müssen {min} bis {max} Spieler verbunden sein.',
    start: 'Los geht’s',
    give: 'Fertig',
    ready: '{n} von {total} fertig',
    go: 'Nicht mehr warten',
    /** Over the button with the number of the chosen one. */
    choose: 'Mein Tipp: {n}',
    /** Beside one's own line. */
    mine: 'deins',
    chosen: 'Dein Tipp: {n}',
    finishTitle: 'Spiel beenden?',
    toLobby: 'Zum Raum',
    toLobbyTitle: 'Spiel beenden?',
  },
};
