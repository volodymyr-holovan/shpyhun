/** Ukrainian UI text: core.settings. */
export const settings = {
  title: 'Налаштування',
  privacy: 'Приватність',

  haptics: 'Вібрація',
  /** Shown in the browser only (not in the Android app). */
  hapticsHintWeb: 'На iPhone у браузері вібрація не працює — там буде лише звук.',
  sound: 'Звуки гри',
  keepAwake: 'Не гасити екран під час гри',

  /** The languages call themselves by their own names. */
  languageTitle: 'Мова',
  /** Under a language that is only begun. */
  languageNone: 'ігри ще не перекладено',
  languageFailed: 'Не вдалося завантажити мову. Перевірте інтернет.',

  /** Browsers only, hidden once the app is on the home screen. */
  homeScreenIos: 'Щоб відкривати гру як застосунок, у Safari натисніть «Поширити», а тоді «На Початковий екран».',
  homeScreenAndroid: 'Щоб відкривати гру як застосунок, додайте її на головний екран у меню Chrome.',

  /** Android 12 and later: which app opens a room link. The quoted button is the system's own. */
  linksTitle: 'Посилання на кімнати',
  linksOn: 'Відкриваються в застосунку.',
  linksOff: 'Зараз відкриваються в браузері. Щоб відкривались у застосунку, у налаштуваннях телефона натисніть «Додати посилання» й позначте volodymyr-holovan.github.io.',
  linksButton: 'Налаштування телефона',

  backupTitle: 'Резервна копія',
  backupHintNative:
    'Ваші набори, список гравців і налаштування всіх ігор в одному файлі. Знадобиться, щоб перенести все на інший телефон.',
  backupHintWeb:
    'Ваші набори, список гравців і налаштування всіх ігор в одному файлі. Браузер може стерти дані, якщо довго не відкривати застосунок, тож копія не завадить.',
  backupSave: 'Зберегти копію',
  backupRestore: 'Відновити',
  savedNative: 'Копію збережено.',
  savedWeb: 'Копію збережено в завантаженнях.',
  saveFailed: 'Не вдалося зберегти файл.',
  fileTooBig: 'Файл завеликий для резервної копії.',
  fileUnreadable: 'Не вдалося прочитати файл.',
  notBackup: 'Це не резервна копія цього застосунку.',

  restoreTitle: 'Відновити з копії?',
  restoreConfirm: 'Відновити',
  /** {modules} is e.g. "3 набори", {players} is e.g. "8 гравців". */
  restoreSummary: 'У копії {modules} і {players}. Ваші теперішні набори, список гравців і налаштування буде замінено.',
  restoreDone: 'Дані відновлено.',

  /** The test version (core/platform/tester.ts). */
  testRow: 'Код тестувальника',
  testTitle: 'Тестова версія',
  testHint: 'Нові функції раніше за всіх. Можуть бути помилки.',
  testGo: 'Перейти на тестову версію',
  testWait: 'Перевіряємо код…',
  testBad: 'Такий код не підходить.',
  testNone: 'Тестової версії зараз немає.',
  testSoon: 'Тестова версія ще не встановлена. Її встановить кнопка оновлення.',
  testBack: 'Повернутися до звичайної',
  testBackLater: 'Звичайна версія прийде з наступним оновленням.',

  resetTitle: 'Почати з чистого аркуша',
  resetHint: 'Видалить ваші набори, список гравців, незавершені ігри й усі налаштування. Повернути не вийде.',
  resetAsk: 'Скинути все?',
  /** What has to be written before everything is deleted, and the word itself. */
  resetType: 'Щоб продовжити, напишіть «{word}».',
  resetWord: 'підтверджую',
  resetCancel: 'Скасувати',
  resetConfirm: 'Скинути',
  resetButton: 'Скинути все',
  resetDone: 'Усе скинуто до початкового стану.',

  /** App name and version in the footer. */
  aboutVersion: 'Шпигун {version}',
  aboutPrivacy: 'Без реклами, акаунтів і збору даних. Усе зберігається лише на цьому пристрої.',
};
