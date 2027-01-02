/** German UI text: core.settings. */
export const settings = {
  title: 'Einstellungen',
  privacy: 'Datenschutz',

  haptics: 'Vibration',
  /** Shown in the browser only (not in the Android app). */
  hapticsHintWeb: 'Auf dem iPhone kann der Browser nicht vibrieren, da bleibt es beim Ton.',
  sound: 'Töne im Spiel',
  keepAwake: 'Display beim Spielen anlassen',

  /** The languages call themselves by their own names. */
  languageTitle: 'Sprache',
  /** Under a language that is only begun. */
  languageNone: 'Spiele noch nicht übersetzt',
  languageFailed: 'Die Sprache lädt nicht. Prüf dein Internet.',

  /** Browsers only, hidden once the app is on the home screen. The quoted buttons are Safari's own. */
  homeScreenIos: 'So wird das Spiel zur App: Tippe in Safari auf „Teilen“ und dann auf „Zum Home-Bildschirm“.',
  homeScreenAndroid: 'So wird das Spiel zur App: Leg es im Chrome-Menü auf den Startbildschirm.',

  /** Android 12 and later: which app opens a room link. The quoted button is the system's own. */
  linksTitle: 'Links zu Räumen',
  linksOn: 'Gehen in der App auf.',
  linksOff: 'Gehen gerade im Browser auf. Soll die App sie öffnen, tippe in den Handy-Einstellungen auf „Link hinzufügen“ und hake volodymyr-holovan.github.io an.',
  linksButton: 'Handy-Einstellungen',

  backupTitle: 'Sicherung',
  backupHintNative:
    'Deine Sets, die Spielerliste und die Einstellungen aller Spiele in einer Datei. Praktisch, wenn du das Handy wechselst.',
  backupHintWeb:
    'Deine Sets, die Spielerliste und die Einstellungen aller Spiele in einer Datei. Öffnest du die App lange nicht, löscht der Browser womöglich alles. Sicher ist sicher.',
  backupSave: 'Sichern',
  backupRestore: 'Wiederherstellen',
  savedNative: 'Sicherung gespeichert.',
  savedWeb: 'Die Sicherung liegt bei den Downloads.',
  saveFailed: 'Speichern hat nicht geklappt.',
  fileTooBig: 'Die Datei ist zu groß für eine Sicherung.',
  fileUnreadable: 'Die Datei ließ sich nicht lesen.',
  notBackup: 'Das ist keine Sicherung dieser App.',

  restoreTitle: 'Daten wiederherstellen?',
  restoreConfirm: 'Wiederherstellen',
  /** {modules} is e.g. "3 Sets", {players} is e.g. "8 Spieler". */
  restoreSummary: 'Die Sicherung enthält {modules} und {players}. Sie ersetzt deine jetzigen Sets, die Spielerliste und die Einstellungen.',
  restoreDone: 'Alles wieder da.',

  /** The test version (core/platform/tester.ts). */
  testRow: 'Code für Tester',
  testTitle: 'Testversion',
  testHint: 'Neue Funktionen vor allen anderen. Es kann noch Fehler geben.',
  testGo: 'Zur Testversion wechseln',
  testWait: 'Code wird geprüft…',
  testBad: 'Dieser Code passt nicht.',
  testNone: 'Gerade gibt es keine Testversion.',
  testSoon: 'Die Testversion ist noch nicht installiert. Das geht über „Updates“ weiter oben.',
  testBack: 'Zurück zur normalen Version',
  testBackLater: 'Die normale Version kommt mit dem nächsten Update.',

  resetTitle: 'Alles auf Anfang',
  resetHint: 'Löscht deine Sets, die Spielerliste, offene Spiele und alle Einstellungen. Ein Zurück gibt es nicht.',
  resetAsk: 'Alles löschen?',
  /** What has to be written before everything is deleted, and the word itself. */
  resetType: 'Schreib „{word}“, um fortzufahren.',
  resetWord: 'bestätigen',
  resetCancel: 'Abbrechen',
  resetConfirm: 'Löschen',
  resetButton: 'Alles löschen',
  resetDone: 'Jetzt ist alles wieder wie am Anfang.',

  /** App name and version in the footer. */
  aboutVersion: 'Spion {version}',
  aboutPrivacy: 'Keine Werbung, keine Konten, keine Datensammelei. Alles bleibt auf diesem Gerät.',
};
