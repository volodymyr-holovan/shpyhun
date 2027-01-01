/** German UI text of «Just One» (namespace `justone`). «ihr» for the table, «du» for whoever holds the phone. */
import { shell } from './shell';

export const justone = {
  ...shell,

  count: 'Wort {n}\u00a0von\u00a0{total}',

  home: {
    rules: 'Regeln',
  },

  setup: {
    title: 'Neues Spiel',
    sayTotal: 'Wir raten {value}',
    words: { one: '{n} Wort', other: '{n} Wörter' },
    totalTitle: 'Wie viele Wörter?',
    totalHint: 'Bei jedem neuen Wort rät jemand anderes.',
    start: 'Starten',
    done: 'Fertig',
  },

  write: {
    open: 'Wort ansehen',
    again: 'Weitermachen',
    hint: 'Das Wort errät {name}. Alle anderen schauen weg.',
    ask: 'Hinweis in einem Wort',
    askSecond: 'Noch ein anderer',
    forWhom: '{name} rät',
    swap: 'Anderes Wort',
    swapped: 'Hier, ein anderes.',
    pass: 'Weitergeben',
    passSub: 'an {name}',
    passAria: 'Verdecken und weitergeben. Als Nächstes {name}',
    lastSub: '{name} rät',
  },

  check: {
    all: 'Alle zusammen',
    hint: '{name} rät und schaut deshalb weg.',
    open: 'Hinweise aufdecken',
    title: 'Doppelte raus',
    titleNone: 'Nichts doppelt',
    how: 'Tippt auf einen Hinweis, der raus soll.',
    out: '{text}: raus',
    show: 'Wort verdecken',
    showSub: '{name} rät',
    showAria: 'Wort verdecken und Hinweise zeigen. {name} rät',
  },

  guess: {
    title: '{name} rät',
    out: { one: '{n} Hinweis ist raus', other: '{n} Hinweise sind raus' },
    nothing: 'Alle Hinweise sind raus',
    pass: 'Passen',
    open: 'Wort zeigen',
  },

  answer: {
    was: 'Das Wort war',
    won: 'Erraten',
    wrong: 'Nicht erraten',
    passed: 'Gepasst: Wort verloren',
    lost: 'Daneben: Das nächste Wort ist auch weg',
    next: 'Weiter',
  },

  end: {
    score: '{won}\u00a0von\u00a0{total}',
    title: 'Erraten',
    again: 'Noch mal',
    people: 'Mitspieler',
    setup: 'Optionen',
    gone: 'Wort verloren',
    bridge: 'Erraten {won}, verloren {lost}, noch offen {left}',
  },

  menu: {
    title: 'Spielmenü',
    swap: 'Anderes Wort für alle',
    skip: 'Ohne meinen Hinweis',
    undo: 'Letztes Wort korrigieren',
    finish: 'Spiel beenden',
    restart: 'Neues Spiel starten',
  },

  online: {
    player: 'Spieler {n}',
    shareText: 'Raumcode für „Just One“: {code}',
    needPlayers: 'Es müssen {min} bis {max} Spieler verbunden sein.',
    start: 'Starten',
    cover: 'Schreib einen Hinweis',
    youGuess: 'Du rätst',
    youWait: 'Warte, bis alle fertig geschrieben haben.',
    checking: 'Gleiche Hinweise fliegen raus.',
    ready: 'Fertig: {n} von {total}',
    go: 'Nicht mehr warten',
    show: 'Fertig, {name} rät',
    sayIt: 'Sag laut, was es ist',
    finish: 'Fertig',
    swapTitle: 'Anderes Wort nehmen?',
    swapBody: 'Alle Hinweise dazu sind dann weg.',
    skipGuesser: 'Jemand anderes rät',
    finishTitle: 'Spiel beenden?',
    finishBody: 'Ihr seht das Ergebnis. Danach geht es nicht weiter.',
    toLobby: 'Zum Raum',
    toLobbyTitle: 'Spiel beenden?',
    toLobbyBody: 'Wörter und Ergebnis verschwinden, alle bleiben im Raum.',
  },

  rules: {
    title: 'Regeln',
    sections: {
      gist: {
        h: 'Worum es geht',
        p: 'Alle bis auf einen kennen das Wort. Jeder schreibt einen Hinweis dazu, und der eine muss raten. Ihr spielt zusammen: alle gegen den Wörterstapel.',
      },
      hint: {
        h: 'Der Hinweis',
        p: 'Ein einziges Wort. Tabu sind das gesuchte Wort, Teile davon, derselbe Wortstamm und Übersetzungen.',
      },
      alike: {
        h: 'Gleiche fliegen raus',
        p: 'Bevor geraten wird, vergleicht ihr die Hinweise. Gleiche Wörter und ihre Formen, etwa „Stern“ und „Sterne“, fliegen alle raus. Schreibt also etwas, worauf am Tisch sonst niemand kommt.',
      },
      check: {
        h: 'Doppelte',
        p: 'Die App sortiert Doppelte selbst aus, und das Handy geht direkt an die Person, die rät. Im Raum seht ihr anderen vorher alle Hinweise und entscheidet selbst: Tippt auf einen, um ihn rauszuwerfen oder zurückzuholen.',
      },
      guess: {
        h: 'Raten',
        p: 'Ein Versuch, laut. Richtig: Das Wort gehört euch. Gepasst: Das Wort ist weg. Daneben: Das nächste ist auch gleich weg.',
      },
      three: {
        h: 'Zu dritt',
        p: 'Jeder schreibt zwei Hinweise, sonst gibt es zu wenig zu raten.',
      },
      online: {
        h: 'Auf mehreren Geräten',
        p: 'Alle schreiben gleichzeitig, jeder auf dem eigenen Gerät. Die Hinweise prüft ihr gemeinsam, und wer rät, sieht nur, was übrig geblieben ist.',
      },
    },
  },
};
