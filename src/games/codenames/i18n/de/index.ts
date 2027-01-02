/** German UI text of «Codenames» (namespace `codenames`). The teams are «Blau» and «Rot», without an article. */
import { shell } from './shell';

export const codenames = {
  ...shell,

  /** A word of the board in a line of text. */
  quoted: '„{word}“',

  side: { blue: 'Blau', red: 'Rot' },
  turn: { blue: 'Blau ist dran', red: 'Rot ist dran' },
  score: 'Übrig bei Blau {blue}, bei Rot {red}',

  home: {
    rules: 'Regeln',
  },

  setup: {
    title: 'Neues Spiel',
    sayFirst: 'Es beginnt {value}',
    first: { any: 'ein zufälliges Team', blue: 'Team Blau', red: 'Team Rot' },
    firstTitle: 'Wer anfängt',
    firstHint: 'Wer anfängt, hat ein Wort mehr.',
    sayTime: 'Pro Zug gibt es {value}',
    noTime: 'Zeit ohne Ende',
    timeTitle: 'Zeit pro Zug',
    timeOff: 'Ohne Uhr',
    timeHint: 'Erst für den Kapitän, dann genauso viel fürs Team. Ist die Zeit um, gibt es nur ein Signal.',
    note: 'Teilt euch in zwei Teams auf, jedes mit einem Kapitän.',
    start: 'Starten',
    done: 'Fertig',
  },

  cover: {
    blue: 'Kapitän Blau',
    red: 'Kapitän Rot',
    hint: 'Nur der Kapitän darf den Schlüssel sehen.',
    open: 'Schlüssel zeigen',
    again: 'Schlüssel noch mal zeigen',
  },

  key: {
    say: 'Sag ein Wort und eine Zahl.',
    count: 'Für wie viele?',
    pass: 'Ans Team weitergeben',
    sub: { one: 'Hinweis für {n} Wort', other: 'Hinweis für {n} Wörter' },
    subZero: 'beliebig viele Versuche',
    back: 'Verdecken',
  },

  board: {
    count: { one: 'Hinweis für {n} Wort', other: 'Hinweis für {n} Wörter' },
    zero: 'Hinweis für null',
    tries: { one: 'noch {n} Versuch', other: 'noch {n} Versuche' },
    endless: 'Versuche ohne Ende',
    looks: 'Schlüssel: {n}×',
    open: 'Aufdecken',
    pick: 'Tippt auf ein Wort',
    stop: 'Genug',
    timeUp: 'Zeit um',
  },

  was: {
    blue: '{word}: gehört Blau',
    red: '{word}: gehört Rot',
    nobody: '{word}: neutral',
    black: '{word}: schwarzes Wort',
  },
  next: { blue: 'Jetzt Kapitän Blau', red: 'Jetzt Kapitän Rot' },

  end: {
    blue: 'Blau gewinnt',
    red: 'Rot gewinnt',
    all: { blue: 'Alle blauen Wörter sind aufgedeckt.', red: 'Alle roten Wörter sind aufgedeckt.' },
    black: { blue: 'Blau hat das schwarze Wort erwischt.', red: 'Rot hat das schwarze Wort erwischt.' },
    less: { blue: 'Blau lag vorn.', red: 'Rot lag vorn.' },
    again: 'Noch mal',
    setup: 'Optionen',
  },

  card: {
    blue: '{word}, blau',
    red: '{word}, rot',
    nobody: '{word}, neutral',
    black: '{word}, schwarz',
    opened: '{card}, aufgedeckt',
    pointed: '{card}. Darauf zeigen: {names}',
  },

  menu: {
    title: 'Spielmenü',
    peek: 'Schlüssel noch mal zeigen',
    fresh: 'Neue Wörter',
    freshTitle: 'Neue Wörter austeilen?',
    freshBody: 'Dieses Spiel endet, ein neues beginnt.',
  },

  online: {
    player: 'Spieler {n}',
    shareText: 'Raumcode für „Codenames“: {code}',
    needPlayers: 'Es müssen {min} bis {max} Spieler verbunden sein.',
    needTwo: 'Jedes Team braucht mindestens zwei Leute.',
    start: 'Starten',
    captain: 'Kapitän',
    empty: 'Noch niemand',
    me: 'Meine Rolle',
    lead: 'Kapitän werden',
    makeLead: 'Zum Kapitän machen',
    to: { blue: 'Zu Blau wechseln', red: 'Zu Rot wechseln' },
    move: { blue: 'Zu Blau schicken', red: 'Zu Rot schicken' },
    rename: 'Namen ändern',
    mix: 'Teams neu mischen',
    coverHint: 'Hier liegt der Schlüssel. Zeig ihn niemandem.',
    yours: 'Finde ein Wort für mehrere von euren.',
    give: 'Hinweis geben',
    clueTitle: 'Hinweis',
    ask: 'Ein Wort',
    onBoard: 'Das Wort liegt schon aus.',
    mine: { blue: 'Du bist bei Blau', red: 'Du bist bei Rot' },
    mineLed: { blue: 'Du bist bei Blau, Kapitän: {name}', red: 'Du bist bei Rot, Kapitän: {name}' },
    turnOwn: 'Ihr seid dran',
    turnTheirs: 'Gegner am Zug',
    thinksOwn: 'Euer Kapitän grübelt',
    thinksTheirs: 'Der andere Kapitän grübelt',
    waitOwn: 'Dein Team deckt auf',
    waitTheirs: 'Die anderen decken auf',
    thinks: { blue: 'Kapitän Blau grübelt', red: 'Kapitän Rot grübelt' },
    wait: { blue: 'Blau deckt auf', red: 'Rot deckt auf' },
    clues: 'Alle Hinweise',
    noCaptain: 'In einem Team ist niemand mehr da. Der Admin kann das Spiel beenden.',
    skip: 'Zug abgeben',
    finish: 'Spiel beenden',
    finishTitle: 'Spiel beenden?',
    finishBody: 'Alle kommen zurück in den Raum, die Wörter sind weg.',
    toLobby: 'Zum Raum',
  },

  rules: {
    title: 'Regeln',
    sections: {
      gist: { h: 'Worum es geht', p: 'Auf dem Tisch liegen fünfundzwanzig Wörter. Neun gehören dem Team, das anfängt, acht dem anderen, sieben sind neutral, eins ist schwarz. Was wem gehört, wissen nur die zwei Kapitäne. Es gewinnt das Team, dessen Wörter zuerst alle aufgedeckt sind.' },
      clue: { h: 'Der Hinweis', p: 'Der Kapitän sagt ein Wort und eine Zahl: So viele Wörter auf dem Tisch passen dazu. Zum Beispiel „Tier, 3“. Wörter vom Tisch und derselbe Wortstamm sind tabu. Mehr darf der Kapitän nicht verraten, auch nicht durch Nicken oder Seufzen.' },
      open: { h: 'Das Team', p: 'Beratet euch laut und deckt die Wörter einzeln auf: Einmal tippen wählt das Wort aus, der Knopf deckt es auf. Ist es eins von euren, dürft ihr weitermachen, insgesamt einmal öfter, als der Kapitän gesagt hat. Ein Wort müsst ihr immer aufdecken.' },
      wrong: { h: 'Daneben', p: 'Ein neutrales Wort beendet den Zug. Ein Wort der Gegner auch, und es zählt für sie. Beim schwarzen Wort habt ihr sofort verloren.' },
      zero: { h: 'Null', p: 'Die Zahl null heißt: „Mit keinem unserer Wörter hat das zu tun.“ Dann dürft ihr beliebig viele aufdecken.' },
      phone: { h: 'Auf einem Handy', p: 'Die Kapitäne nehmen das Handy abwechselnd: Sie sehen den Schlüssel, geben den Hinweis, stellen die Zahl ein und reichen es dem Team.' },
      online: { h: 'Auf mehreren Geräten', p: 'Der Kapitän hat den Schlüssel immer auf dem eigenen Bildschirm, die Wörter sehen alle. Ihr seht auch, wer auf welches Wort zeigt. Aufdecken darf jeder im Team.' },
    },
  },
};
