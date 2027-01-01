/** German UI text of «17 %» (namespace `balderdash`). «ihr» for the table, «du» for whoever holds the phone. */
import { shell } from './shell';

export const balderdash = {
  ...shell,

  count: 'Wort {n}\u00a0von\u00a0{total}',

  home: {
    rules: 'Regeln',
  },

  setup: {
    title: 'Neues Spiel',
    sayTotal: 'Wir spielen {value}',
    words: { one: '{n} Wort', other: '{n} Wörter' },
    totalTitle: 'Wie viele Wörter?',
    totalHint: 'Zu jedem Wort denkt sich jeder eine Bedeutung aus.',
    start: 'Starten',
    done: 'Fertig',
  },

  word: {
    ask: 'Kennt das jemand? Dann nehmt ein anderes.',
    swap: 'Anderes Wort',
    swapped: 'Hier, ein anderes.',
    start: 'Erfinden',
  },

  write: {
    field: 'Was ist das?',
  },

  open: {
    other: 'Gehört zu „{word}“',
    real: 'In Wahrheit',
  },

  score: {
    next: 'Nächstes Wort',
  },

  menu: {
    swapTitle: 'Anderes Wort nehmen?',
    swapBody: 'Alles Geschriebene ist dann weg.',
  },

  online: {
    player: 'Spieler {n}',
    shareText: 'Raumcode für „17\u00a0%“: {code}',
    cover: 'Denk dir aus, was das heißt.',
    know: 'Kenne ich schon',
    which: 'Welche ist echt?',
    pick: 'Wähl eine Bedeutung',
    finishBody: 'Ihr seht die Punkte. Danach geht es nicht weiter.',
    toLobbyBody: 'Wörter und Punkte verschwinden, alle bleiben im Raum.',
  },

  rules: {
    title: 'Regeln',
    sections: {
      gist: {
        h: 'Worum es geht',
        p: 'Alle sehen ein seltenes Wort, das niemand kennt. Jeder erfindet eine Bedeutung dazu, und eine ist echt, aus dem Wörterbuch. Welche stimmt?',
      },
      write: {
        h: 'Erfinden',
        p: 'Schreibt kurz und trocken, wie im Wörterbuch. Kennt jemand das Wort, nehmt ein anderes.',
      },
      vote: {
        h: 'Abstimmen',
        p: 'Lest alle Bedeutungen laut vor. Auf drei zeigt jeder mit den Fingern seine Nummer, und einer tippt die Antworten ein.',
      },
      points: {
        h: 'Punkte',
        p: 'Für die echte Bedeutung: 2 Punkte. Für jeden, der auf deine reinfällt: 1 Punkt. Für die eigene Erfindung zu stimmen bringt nichts.',
      },
      few: {
        h: 'Kleine Runde',
        p: 'Auf dem Tisch liegen immer mindestens fünf Bedeutungen. Seid ihr zu dritt, mischt die App echte Bedeutungen anderer Wörter dazu.',
      },
      online: {
        h: 'Auf mehreren Geräten',
        p: 'Alle schreiben und stimmen gleichzeitig ab, jeder auf dem eigenen Gerät. Deine Bedeutung ist markiert, sie kannst du nicht wählen.',
      },
    },
  },
};
