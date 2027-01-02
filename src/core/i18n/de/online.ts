/** German UI text: core.online (online play, any game). Contract: docs/concepts/07-online-ui-contract.md. */
export const online = {
  /** Entry points. */
  play: 'Auf mehreren Handys spielen',
  /** The same, as the title of the entry screen (it has to fit 320 px). */
  title: 'Mehrere Handys',
  create: 'Raum erstellen',
  join: 'Beitreten',
  /** On the menu: back into the room this phone is or was in. */
  backTo: 'Zurück in Raum {code}, „{game}“',
  codeLabel: 'Raumcode',
  /** Placeholder of the code field: what a code looks like. */
  codeHint: 'XXXXX',
  nameLabel: 'Dein Name',
  nameHint: 'Muss nicht sein',
  share: 'Teilen',
  /** Title of the system share sheet. */
  shareTitle: 'Einladung in den Raum',
  /** Share-sheet text; {code} is a code such as «A7K3M». The room link follows on its own line. */
  shareText: 'Raumcode für „Spion“: {code}',
  copy: 'Code kopieren',
  copied: 'Code kopiert',
  /** The code and the link were copied (no system share sheet). */
  inviteCopied: 'Einladung kopiert',
  /** A room link was opened while something is unfinished; {game} is its name, {code} a room code. */
  linkAsk: 'Dem Raum beitreten?',
  linkAskGame: 'Auf diesem Gerät ist „{game}“ noch nicht zu Ende. Der Spielstand bleibt erhalten, du findest ihn im Menü.',
  linkAskRoom: 'Dieses Gerät ist noch im Raum {code} („{game}“). Um später zurückzukommen, brauchst du den Code.',
  linkStay: 'Zurück zum Spiel',
  /** The code led to a room of another game, and the app went there; {game} is its name. */
  otherGame: 'In diesem Raum läuft „{game}“',
  /** A room link opened in an Android browser: the installed app can take it over. */
  openApp: 'In der App öffnen',
  leave: 'Raum verlassen',
  /** States. */
  searching: 'Raum wird gesucht\u00a0…',
  /** Joining a room with a game in progress: the admin has to let this phone in. */
  asking: 'Das Spiel läuft. Der Admin muss dich reinlassen.',
  /** Joining: back to a saved room, or the room looks for the seat of this name. */
  returning: 'Wir holen dich zurück ins Spiel\u00a0…',
  waitingHost: 'Warten auf das Gerät mit dem Spiel\u00a0…',
  lost: 'Keine Verbindung',
  /** The same as `waitingHost`, in the band. */
  waitingShort: 'Warten auf Netz\u00a0…',
  /** Presence of a player. */
  presence: {
    online: 'verbunden',
    unstable: 'wackliges Netz',
    offline: 'offline',
  },
  /** Marks next to names. */
  adminMark: 'Admin',
  actingMark: 'Ersatz-Admin',
  youMark: 'du',
  /** Errors (net store `error`). */
  errors: {
    noRelay: 'Der Raumserver antwortet nicht. Hast du Internet?',
    notFound: 'Raum nicht gefunden. Stimmt der Code?',
    kicked: 'Der Admin hat dich rausgeworfen.',
    badCode: 'Ein Code hat mindestens 5 Zeichen: Buchstaben und Ziffern.',
    clock: 'Prüf die Uhr auf deinem Gerät: Sie geht deutlich vor oder nach.',
    denied: 'Der Admin hat dich nicht reingelassen.',
    full: 'Der Raum ist schon voll.',
    wrongGame: 'Der Code ist für ein anderes Spiel.',
    otherVersion: 'Der Raum läuft mit einer anderen Version der App. Aktualisiert sie auf allen Geräten.',
    /** This device's seat went on with another device of the same name. */
    moved: 'Dein Platz ist jetzt auf einem anderen Gerät. Ist die App dort schon zu, komm hier mit demselben Namen und Code wieder rein.',
  },
  /** Notices (net store `notices`); {name} is a player's name. */
  notices: {
    /** Somebody came back to their seat with another device: everyone sees it, so no seat is taken in silence. */
    returned: '{name} ist mit einem anderen Gerät zurück',
    actingAdmin: '{name} springt als Admin ein',
    adminBack: '{name} ist wieder Admin',
    /** A message did not fit on the wire; it is retried (never silently dropped). */
    tooBig: 'Der Spielstand passte nicht in eine Nachricht. Neuer Versuch.',
  },
  /** Late-join approval (the admin's prompt); {name} is the joiner's name. */
  askTitle: '{name} möchte mitspielen',
  askNoName: 'Jemand Neues',
  askBody: 'Das Spiel läuft schon. Bis zum nächsten heißt es zuschauen.',
  admit: 'Reinlassen',
  deny: 'Nein',
  /** Admin actions. */
  admin: {
    transfer: 'Admin abgeben',
    transferConfirm: 'Soll {name} jetzt Admin sein?',
    kick: 'Aus dem Raum werfen',
    kickConfirm: '{name} aus dem Raum werfen?',
  },
  /** The online screens load on demand. */
  loadFailed: 'Das Online-Spiel lädt nicht. Prüf dein Internet und versuch es noch mal.',
  /** Back to a room after the app was closed; {code} is the room code. */
  resume: 'Zurück in Raum {code}',
  /** The menu, after this phone lost a room; {game} is the game's name. */
  dropped: '„{game}“ läuft ohne dich weiter. Raum {code}.',
  droppedLobby: '„{game}“: Raum {code} wartet auf dich.',
  droppedBack: 'Wieder rein',
  /** Lobby: the title, the list of people. */
  room: 'Raum',
  players: 'Spieler',
  waitingAdmin: 'Gleich startet der Admin.',
  /** Closes the own card. */
  hideCard: 'Verdecken',
  /** Who still has to look at the card; {names} is a list. */
  waitingFor: 'Es fehlen noch: {names}',
  /** Somebody who came in the middle of a round. */
  waitRound: 'Die Runde läuft. Ab der nächsten bist du dabei.',
  /** On the phones of those who wait for the admin's next step. */
  adminLeads: 'Jetzt ist der Admin dran.',
  /** Leaving a room. */
  leaveConfirm: 'Raum verlassen?',
  leaveBody: 'Mit demselben Namen und Code kommst du wieder rein.',
  stay: 'Bleiben',
  /** The connection sheet. */
  connTitle: 'Raum und Verbindung',
  /** {open} of {total} relays connected. */
  relays: 'Raumserver: {open} von {total}',
  /** Who holds the game now; {name}. */
  hostIs: 'Das Spiel läuft auf dem Gerät von {name}',
  hostIsMe: 'Das Spiel läuft auf deinem Gerät',
  /** Privacy line shown once at the online entry (CLAUDE.md rule 5). */
  accept: 'Mit dem Beitritt akzeptierst du die',
  rules: 'Regeln für Räume',
  privacy: 'Die Geräte verbinden sich über fremde, öffentliche Server. Die können nicht mitlesen, sie sehen nur eure IP-Adressen.',
};
