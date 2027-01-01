/** German UI text: core.update (app updates in the Android app). */
export const update = {
  title: 'Updates',
  /** Settings hint; {version} is the installed version. */
  hint: 'Version {version}. Die App schaut selbst auf GitHub nach neuen Versionen und fragt dich dann. Sonst verschickt sie nichts.',
  check: 'Nach Updates suchen',
  /** aria-label of the download progress bar. */
  progressLabel: 'Update wird geladen',

  update: 'Aktualisieren',
  retry: 'Noch mal versuchen',
  allowAndInstall: 'Erlauben und installieren',
  install: 'Installieren',

  available: 'Version {version} ist da.',
  /** {size} is formatted by sizeMb. */
  availableWithSize: 'Version {version} ist da, {size}.',
  downloading: 'Version {version} wird geladen\u00a0… {percent}\u00a0%',
  permission: 'Android fragt, ob „Spion“ Updates installieren darf. Erlaub es und komm dann hierher zurück.',
  ready: 'Version {version} ist geladen. Bestätige die Installation im Fenster von Android.',
  checking: 'Wir schauen nach\u00a0…',
  latest: 'Du hast die neueste Version.',
  offline: 'GitHub antwortet nicht. Prüf dein Internet.',
  downloadFailed: 'Das Update lädt nicht. Prüf dein Internet und versuch es noch mal.',
  invalidFile: 'Die Update-Datei ist beschädigt oder stammt nicht von uns. Wir haben sie nicht installiert.',

  /** File size in megabytes; {size} is e.g. "12,3". */
  sizeMb: '{size}\u00a0MB',
};
