/**
 * The game screen. Names of players stay as they are and never meet a word with a gender:
 * «Mara ist raus», «Aufs Opfer zeigt Nr. 5».
 */
export const game = {
  /** The game screen opened with no game in progress. */
  ended: 'Spiel beendet',
  toHome: 'Zum Start',
  menu: 'Spielmenü',
  undo: 'Letzten Schritt zurücknehmen',

  card: {
    /** Above the role, the same on every card. */
    forYou: '{name}, nur für dich',
    family: 'Deine Familie: {names}.',
    familyAlone: 'Komplizen hast du keine.',
    donMark: '{name} (Pate)',
    shooterYou: 'Aufs Opfer zeigst du.',
    shooterIs: 'Aufs Opfer zeigt {name}.',
    commissarIs: 'Kommissar: {name}.',
    sergeantIs: 'Dein Wachtmeister: {name}.',
    loverIs: 'Dein Herz gehört {name}.',
  },

  deal: {
    count: '{index} von {total}',
    countLabel: 'Spieler {index} von {total}',
    hintOthers: 'Alle anderen schauen weg.',
    /** The first cover of a game without names. */
    seatsHint: 'Danach geht das Handy im Uhrzeigersinn weiter.',
    hintHidden: 'Deine Rolle ist verdeckt. Deckst du sie noch mal auf, erfahren es später alle.',
    open: 'Rolle aufdecken',
    again: 'Noch mal schauen',
    passWord: 'Weitergeben',
    passSub: 'an {name}',
    passAria: 'Rolle verdecken und weitergeben. Als Nächstes: {name}',
    hideWord: 'Verdecken',
    hideSub: 'und hinlegen',
    hideAria: 'Rolle verdecken und das Handy auf den Tisch legen',
    toHostSub: 'zur Spielleitung',
    toHostAria: 'Rolle verdecken und das Handy der Spielleitung geben',
    /** Public, on every day: who opened their card more than once. */
    rechecks: 'Rolle noch mal angesehen: {list}',
    recheckOne: '{name} ×{n}',
  },

  handoff: {
    title: 'Gebt das Handy der Spielleitung',
    lead: 'Jetzt sind alle Rollen darauf.',
    start: 'Los geht’s',
  },

  /** The ⋯ menu. */
  more: {
    title: 'Spielmenü',
    myRole: 'Meine Rolle',
    left: 'Jemand ist weg',
    table: 'Übersicht',
    takeover: 'Leitung übernehmen',
    redeal: 'Neu austeilen',
    people: 'Spieler ändern',
    pause: 'Später weiterspielen',
    quit: 'Spiel beenden',
    go: 'Weiterspielen',
    redealTitle: 'Neu austeilen?',
    redealBody: 'Dieses Spiel ist dann vorbei, es gibt neue Rollen.',
    redealt: 'Alles auf Anfang, los geht’s beim ersten Spieler.',
    redealFailed: 'Das Austeilen hat nicht geklappt.',
    quitTitle: 'Spiel beenden?',
    quitBody: 'Die Stadt hat nicht alle gefunden. Also gewinnen die, die sie gesucht hat. Alle Rollen werden aufgedeckt.',
    /** Before anybody has played: nothing to count. */
    quitDeal: 'Die Rollen sind dann weg.',
    quitYes: 'Beenden und aufdecken',
    no: 'Nein',
  },

  left: {
    who: 'Wer ist weg?',
    ask: 'Spielt {name} nicht mehr mit?',
    /** An open game: like every death. */
    body: 'Die Rolle erfahren dann alle.',
    bodyClosed: 'Die Rolle bleibt bis zum Ende geheim.',
    yes: 'Ja, rausnehmen',
    /** Said after that; a lover may have followed. */
    gone: 'Nicht mehr dabei: {name}',
    goneMany: 'Nicht mehr dabei: {names}',
    ok: 'Weiter',
  },

  recheck: {
    who: 'Wessen Rolle?',
    note: 'Alle erfahren, wer noch mal geschaut hat.',
    hint: 'Nur {name} schaut hin, alle anderen schauen weg.',
    hide: 'Verdecken',
    cancel: 'Doch nicht',
    done: 'Fertig',
  },

  takeover: {
    who: 'Wer übernimmt?',
    hint: 'Nur {name} schaut hin. Ab jetzt siehst du alle Rollen und leitest das Spiel bis zum Ende.',
    open: 'Rollen aufdecken',
    cancel: 'Handy leitet weiter',
  },

  table: {
    open: 'Übersicht',
    title: 'Übersicht',
    ask: 'Alle Rollen zeigen?',
    askBody: 'Nur die Spielleitung darf hinschauen.',
    show: 'Zeigen',
    lover: 'verliebt',
    alibi: 'Alibi',
  },

  night: {
    title: 'Nacht {n}',
    acquaintance: 'Kennenlernnacht',
    placePhone: 'Legt das Handy in die Mitte. Hörst du deine Rolle, mach die Augen auf und tipp deine Wahl an.',
    hostTimed: 'Das Handy macht die Ansagen. Du tippst nur an, wer gewählt wurde.',
    begin: 'Nacht beginnen',
    pause: 'Pause',
    pausedTitle: 'Nachtpause',
    pausedLead: 'Augen zu. Der letzte Zug fängt noch mal von vorn an.',
    resume: 'Alle schlafen',
    confirm: 'Bestätigen',
    change: 'Ändern',
    /** The step started over, and this role had already had its answer. */
    checked: 'In dieser Nacht wurde schon überprüft',
    accepted: 'Notiert',
    left: 'Noch {n}\u00a0s',
    lovers: 'Verliebte',
    deadRole: 'Diese Rolle ist raus. Halt die Pause trotzdem ein.',
    hiddenForHost: 'Für die Spielleitung',
    showForHost: 'Zeigen',
    next: 'Weiter',
    isMafia: 'Mafia',
    notMafia: 'Nicht Mafia',
    isCommissar: 'Kommissar',
    notCommissar: 'Nicht Kommissar',
    sameTeam: 'Ein Team',
    diffTeam: 'Zwei Teams',
    ask: {
      kill: 'Wen tötet ihr?',
      killAlone: 'Wen tötest du?',
      heal: 'Wen rettest du?',
      guard: 'Wen beschützt du?',
      visit: 'Wen lädst du ein?',
      check: 'Wen überprüfst du?',
      compare: 'Welche zwei vergleichst du?',
      link: 'Wer soll sich verlieben?',
      cover: 'Wen verdächtigst du?',
    },
  },

  morning: {
    /** Followed by the name, or by several. */
    died: 'Nicht mehr aufgewacht ist',
    diedMany: 'Nicht mehr aufgewacht sind',
    nobodyDied: 'Alle haben die Nacht überlebt',
    /** Followed by the name. */
    out: 'Raus ist',
    outMany: 'Raus sind',
    nobodyOut: 'Niemand fliegt raus',
    roleHidden: 'Rolle geheim',
    lovers: 'Die Verliebten können nicht ohneeinander.',
    suicideWon: 'Der Narr hat, was er wollte: Das ist sein ganz persönlicher Sieg.',
    goesOn: 'Weiter geht’s.',
    lastWord: 'Letzte Worte',
    kamikaze: 'Wen nimmt {name}\u00a0mit?',
    kamikazeConfirm: 'Mitnehmen',
    kamikazeTake: 'Mitnehmen: {name}',
    next: 'Weiter',
    toDay: 'Der Tag beginnt',
    toNight: 'Es wird Nacht',
    toWinner: 'Wer hat gewonnen?',
  },

  day: {
    title: 'Tag {n}',
    question: 'Wer von\u00a0euch ist die\u00a0Mafia?',
    clockLabel: 'Zeit am Tag',
    start: 'Timer starten',
    pause: 'Pause',
    resume: 'Weiter',
    addMinute: '+1\u00a0Min.',
    addMinuteAria: 'Eine Minute mehr',
    over: 'Die Zeit ist um',
    vote: 'Abstimmen',
    /** The picture of the town, for a screen reader. */
    living: { one: 'In der Stadt lebt noch {n} Mensch', other: 'In der Stadt leben noch {n} Menschen' },
  },

  vote: {
    title: 'Wen wirft die Stadt raus?',
    back: 'Weiterreden',
    out: '{name} ist raus',
    /** The same button before anybody is chosen. */
    outNobody: 'Raus ist …',
    nobody: 'Niemand',
    tieRule: 'Gleichstand? Dann verteidigt euch.',
    alibi: '{name} hat ein Alibi und kann nicht rausfliegen.',
    alibiMark: 'Alibi',
    count: 'Hände zählen',
    pick: 'Ohne Zählen',
    countTitle: 'Wie viele Hände?',
    /** Hands that are still down: they are votes for nobody. */
    down: 'Hände unten: {n}',
    hands: 'Hände gegen {name}',
    nobodyOut: 'Niemand fliegt raus',
    toDefence: 'Zur Verteidigung',
    defence: 'Verteidigung',
    revote: 'Noch mal abstimmen',
  },

  end: {
    town: 'Die Bürger gewinnen',
    mafia: 'Die Mafia gewinnt',
    maniac: 'Der Serienmörder gewinnt',
    draw: 'Unentschieden: Stadt\u00a0leer',
    suicideToo: 'Auch der Narr gewinnt: {name}',
    again: 'Noch mal',
    people: 'Mitspieler',
    story: 'So lief es ab',
  },

  /** «So lief es ab»: what each role did, night by night. {a}, {b} are players. */
  story: {
    quietNight: 'Niemand gestorben',
    quietDay: 'Niemand rausgeworfen',
    cupid: 'Amor verkuppelt: {a} und {b}',
    courtesan: 'Femme fatale lädt ein: {a}',
    mafia: 'Mafia schießt auf: {a}',
    don: 'Pate überprüft: {a}',
    maniac: 'Serienmörder überfällt: {a}',
    doctor: 'Arzt behandelt: {a}',
    bodyguard: 'Leibwächter beschützt: {a}',
    commissar: 'Kommissar überprüft: {a}',
    sergeant: 'Wachtmeister überprüft: {a}',
    journalist: 'Reporter vergleicht: {a} und {b}',
    /** Added to a check: «Kommissar überprüft: Nr. 2 – Mafia». */
    isMafia: '{line} – Mafia',
    notMafia: '{line} – nicht Mafia',
    isCommissar: '{line} – Kommissar',
    notCommissar: '{line} – nicht Kommissar',
    same: '{line} – ein Team',
    differ: '{line} – zwei Teams',
    out: {
      mafia: 'Opfer der Mafia: {name}',
      maniac: 'Opfer des Serienmörders: {name}',
      lover: 'Aus Liebeskummer gestorben: {name}',
      courtesan: 'Mit der Femme fatale tot: {name}',
      kamikaze: 'Vom Draufgänger mitgenommen: {name}',
      vote: 'Von der Stadt verbannt: {name}',
      left: 'Nicht mehr dabei: {name}',
    },
  },
};
