/** Ukrainian UI text: core.update (app updates in the Android app). */
export const update = {
  title: 'Оновлення',
  /** Settings hint; {version} is the installed version. */
  hint: 'Версія {version}. Застосунок сам перевіряє нові версії на GitHub і пропонує оновитися. Більше він нічого не надсилає.',
  check: 'Перевірити оновлення',
  /** aria-label of the download progress bar. */
  progressLabel: 'Завантаження оновлення',

  update: 'Оновити',
  retry: 'Спробувати ще раз',
  allowAndInstall: 'Дозволити й встановити',
  install: 'Встановити',

  available: 'Вийшла версія {version}.',
  /** {size} is formatted by sizeMb. */
  availableWithSize: 'Вийшла версія {version} · {size}.',
  downloading: 'Завантаження версії {version}… {percent}%',
  permission: 'Android просить дозволити «Шпигуну» встановлювати оновлення. Увімкніть дозвіл і поверніться сюди.',
  ready: 'Версію {version} завантажено. Підтвердьте встановлення у вікні Android.',
  checking: 'Перевіряємо…',
  latest: 'У вас остання версія.',
  offline: 'Не вдалося зв’язатися з GitHub. Перевірте інтернет.',
  downloadFailed: 'Не вдалося завантажити оновлення. Перевірте інтернет і спробуйте ще раз.',
  invalidFile: 'Файл оновлення пошкоджений або підписаний іншим ключем, тож його не встановлено.',

  /** File size in megabytes; {size} is e.g. "12,3". */
  sizeMb: '{size} МБ',
};
