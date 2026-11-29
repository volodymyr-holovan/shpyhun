/** Ukrainian UI text: core.settings. */
export const settings = {
  title: 'Налаштування',

  themeTitle: 'Тема меню',
  /** aria-label of the theme picker. */
  themeLabel: 'Тема',
  themeSystem: 'Як у системі',
  themeLight: 'Світла',
  themeDark: 'Темна',
  themeHint: 'Екрани самої гри завжди темні: у напівтемряві світлий екран видно з іншого кінця кімнати.',

  revealTitle: 'Як показувати роль',
  /** aria-label of the reveal-mode picker. */
  revealLabel: 'Показ ролі',
  revealHold: 'Утримуванням',
  revealTap: 'Дотиком',
  revealHoldHint: 'Роль видно, поки палець на екрані. Найнадійніше: передати телефон із відкритою роллю неможливо.',
  revealTapHint: 'Дотик відкриває роль, ще один — ховає. Через 8 секунд вона сховається сама.',

  haptics: 'Вібрація',
  /** Shown in the browser only (not in the Android app). */
  hapticsHintWeb: 'На iPhone у браузері вібрація не працює — там буде лише звук.',
  sound: 'Звук, коли час вийшов',
  keepAwake: 'Не гасити екран під час гри',

  backupTitle: 'Резервна копія',
  backupHintNative:
    'Ваші модулі, список гравців і налаштування в одному файлі. Знадобиться, щоб перенести все на інший телефон або не втратити після перевстановлення.',
  backupHintWeb:
    'Ваші модулі, список гравців і налаштування в одному файлі. Браузер може стерти дані, якщо довго не відкривати застосунок, — копія про всяк випадок.',
  /** Appended after the backup hint; {modules} is e.g. "3 модулі". */
  backupModules: 'Зараз у вас {modules}.',
  backupSave: 'Зберегти копію',
  backupRestore: 'Відновити',
  savedNative: 'Копію збережено.',
  savedWeb: 'Копію збережено в завантаженнях.',
  saveFailed: 'Не вдалося зберегти файл.',
  fileTooBig: 'Файл завеликий для резервної копії.',
  fileUnreadable: 'Не вдалося прочитати файл.',
  notBackup: 'Це не резервна копія «Шпигуна».',

  restoreTitle: 'Відновити з копії?',
  restoreConfirm: 'Відновити',
  /** {modules} is e.g. "3 модулі", {players} is e.g. "8 гравців". */
  restoreSummary: 'У копії: {modules}, {players} у списку. Поточні власні модулі й список гравців буде замінено.',
  restoreDone: 'Дані відновлено.',

  resetTitle: 'Почати з чистого аркуша',
  resetHint: 'Видалить ваші модулі, список гравців і всі налаштування. Повернути не вийде.',
  resetHoldHint: 'Утримуйте півтори секунди',
  resetButton: 'Скинути все',
  resetDone: 'Усе скинуто до початкового стану.',

  /** App name and version in the footer. */
  aboutVersion: 'Шпигун {version}',
  aboutPrivacy: 'Грає без інтернету. Без реклами, акаунтів і збору даних — усе зберігається лише на цьому пристрої.',
};
