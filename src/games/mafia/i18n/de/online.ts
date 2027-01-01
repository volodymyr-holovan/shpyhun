/**
 * Online „Mafia“: every phone shows only its own role, so the phone speaks to one person («du»). What is
 * the same on one phone (the card, the night's questions, the vote) is in game.ts and setup.ts.
 */
export const online = {
  /** Default name by join order. */
  player: 'Spieler {n}',
  /** Share-sheet text; {code} is a code such as «A7K3M». */
  shareText: 'Raumcode für „Mafia“: {code}',
  lobby: {
    needPlayers: 'Ausgeteilt wird, sobald ihr mindestens {min} seid.',
    /** Enough people, but some phones have not said yet which version they run. */
    connecting: 'Geräte verbinden sich …',
    outdated: 'Bitte die App aktualisieren: {names}',
    sayNight: 'Die Nacht dauert {value}',
    nightSeconds: '{n} Sekunden',
    nightTitle: 'So lange dauert die Nacht',
    nightShort: '{n}\u00a0s',
    nightHint: 'Mehr Leute, längere Nacht.',
    sayVoice: 'Der Erzähler spricht {value}',
    sayNoVoice: 'Der Erzähler {value}',
    /** Where all the roles are during a game: said before anybody plays. */
    holders: 'Während des Spiels liegen alle Rollen nur auf zwei Geräten: auf dem, das das Spiel leitet, und auf einem Ersatzgerät.',
  },
  /** The recorded host. */
  voice: {
    title: 'Wo spricht der Erzähler?',
    all: 'Auf jedem Gerät',
    admin: 'Nur auf dem Gerät des Admins',
    off: 'Nirgends',
    saidAll: 'auf jedem Gerät',
    saidAdmin: 'nur auf dem Gerät des Admins',
    saidOff: 'schweigt',
    /** This phone's own mute, not the room's setting. */
    local: 'Der Erzähler spricht auf diesem Gerät',
  },
  /** The game is locked: the phones that hold it are gone. */
  lock: {
    title: 'Das Spiel wartet',
    waiting: 'Weiter geht es, sobald {names} wieder da ist.',
    or: ' oder ',
    abandon: 'Spiel beenden',
    abandonConfirm: 'Spiel beenden?',
    abandonBody: 'Alle kommen zurück in den Raum. Die Rollen bleiben geheim.',
  },
  card: {
    myRole: 'Meine Rolle',
    hint: 'Lass niemanden mitlesen.',
    close: 'Schließen',
    /** Everybody looks at their own phone. */
    seenCount: 'Rolle gesehen: {seen}\u00a0von\u00a0{total}',
    waitingFor: 'Es fehlen noch: {names}',
    start: 'Ohne Warten starten',
    reDealt: 'Neu ausgeteilt. Sieh dir deine Rolle an.',
    /** Until the deal is safe on two phones. */
    dealing: 'Wir teilen aus …',
    /** What the checks have shown so far. */
    notes: 'Was du weißt',
  },
  night: {
    /** The cover: the same on every phone, whatever its role. */
    cover: 'Meinen Zug aufdecken',
    intro: 'Alle wählen, auch die Bürger. Lass niemanden mitlesen.',
    ask: {
      compare: 'Wen vergleichst du?',
      compare2: 'Mit wem?',
      link2: 'Und in wen?',
      trust: 'Und wem vertraust du?',
    },
    refused: 'Diese Person kannst du nicht wählen',
    mine: 'Deine Wahl: {names}',
    none: 'niemand',
    locked: 'Deine Wahl steht',
    /** For the family: whom the shooter has picked, and what the others think. */
    target: 'Ziel: {name}',
    noTarget: 'Noch kein Ziel gewählt',
    suggested: 'Vorschläge: {names}',
  },
  /** The morning opens with what the own night has shown, on every living phone. */
  result: {
    /** The cover: the same on every phone, whether the night has shown anything or not. */
    cover: 'Was die Nacht ergab',
    open: 'Aufdecken',
    lead: 'Das siehst nur du.',
    /** A check: «Mara: Mafia», «Mara und Jan: Ein Team» (the result with its capital). */
    one: '{name}: {res}',
    two: '{a} und {b}: {res}',
    linked: 'Die beiden sind verliebt',
    pair: 'Dein Herz gehört {name}',
    sergeant: 'Der Kommissar überprüft {name}: {res}',
    noTarget: 'Kein Ziel gewählt, niemand stirbt',
  },
  out: 'Du bist raus',
  outLead: 'Kein Wort bis zum Ende.',
  spectator: 'Du schaust zu',
  spectatorLead: 'Im nächsten Spiel bist du dabei.',
  lastWordMine: 'Deine letzten Worte',
  defenceMine: 'Deine Verteidigung',
  morning: {
    kamikazeMine: 'Wen nimmst\u00a0du\u00a0mit?',
    kamikazeOther: '{name} sucht aus, wer mit\u00a0rausfliegt',
    toNight: 'Nacht in {n}\u00a0s',
  },
  day: {
    title: 'Wen klagst du an?',
    lead: 'Abgestimmt wird nur über Angeklagte.',
    /** Next to the name of somebody who will be on the vote. */
    named: 'angeklagt',
    /** For those who are out. */
    nominees: 'Angeklagt: {names}',
    noNominees: 'Noch ist niemand angeklagt.',
  },
  vote: {
    change: 'Bis zum Auszählen kannst du noch wechseln.',
    cast: 'Abgestimmt: {n}\u00a0von\u00a0{total}',
    close: 'Stimmen auszählen',
    closeMissingTitle: 'Stimmen auszählen?',
    closeMissing: { one: '{n} Spieler ist offline und stimmt nicht mit.', other: '{n} Spieler sind offline und stimmen nicht mit.' },
    ballots: 'Wer gegen wen',
    offline: 'Offline: {names}',
  },
  admin: {
    title: 'Steuerung',
    pause: 'Pause',
    resume: 'Fortsetzen',
    minute: '+1\u00a0Min.',
    next: 'Weiter',
    skip: 'Überspringen',
    endGame: 'Spiel beenden',
    endConfirm: 'Spiel beenden?',
    endBody: 'Die Stadt hat nicht alle gefunden. Also gewinnen die, die sie gesucht hat. Alle sehen alle Rollen.',
    remove: 'Rausnehmen',
    removeConfirm: 'Spielt {name} nicht mehr mit?',
    removeBody: 'Das Gerät bleibt zum Zuschauen im Raum.',
    /** The host moves to this phone (in a game: only to a phone that holds the roles). */
    makeHost: 'Spiel auf dieses Gerät holen',
    /** A spectator's phone takes the seat of a player who is not there. */
    reseat: 'Platz im Spiel geben',
    reseatTitle: 'Wessen Platz bekommt {name}?',
    reseatNone: 'Alle Spieler sind verbunden.',
  },
  paused: 'Pause',
  stopped: 'Spiel beendet',
};
