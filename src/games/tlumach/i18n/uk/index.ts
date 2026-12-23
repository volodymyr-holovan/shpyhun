/**
 * Ukrainian text of «Тлумач» (namespace `tlumach`, merged in src/i18n/catalog.ts).
 * Team names are free text, so no message makes a verb agree with one: «Хід команди» and the name
 * under it, never «{name} пояснюють».
 */
export const tlumach = {
  title: 'Тлумач',
  description: 'Поясніть слово команді, не називаючи його. На час.',
  /** The dictionary entry on the poster and the home screen. */
  entry: {
    pos: 'ч.',
    def: 'Той, хто пояснює слово, не називаючи його.',
  },
  home: {
    back: 'Ігри',
    rules: 'Правила',
    sectionsLabel: 'Розділи',
    newGame: 'Нова гра',
    continue: 'Продовжити',
    drop: 'Скинути',
    dropTitle: 'Скинути гру?',
    dropBody: 'Рахунок незавершеної гри зникне.',
    dropKeep: 'Залишити',
  },
  levels: {
    easy: 'Легкі',
    normal: 'Звичайні',
    hard: 'Складні',
    easyHint: 'Підходять і дітям',
    hardHint: 'Почуття, риси, вислови',
  },
  setup: {
    title: 'Нова гра',
    teams: 'Команд',
    teamsStepper: 'команди',
    rename: 'Змінити назву: {name}',
    renameTitle: 'Назва команди',
    shuffle: 'Інші назви',
    words: 'Слова',
    score: 'Час і бали',
    /** Value of the row: «60 с · до 30». */
    scoreValue: '{sec} · до {n}',
    sec: '{n} с',
    time: 'Час на хід',
    target: 'Грати до',
    targetAuto: 'Авто',
    /** The targets are 20, 30 and 50, so one form is enough. */
    targetHint: 'За кількістю команд. Зараз — до {n} балів.',
    lastForAll: 'Останнє слово — для всіх',
    lastForAllHint: 'Коли час вийшов, його вгадують усі команди.',
    penalty: 'Пропуск коштує бал',
    done: 'Готово',
    next: 'Далі',
    loading: 'Завантажуємо слова…',
  },
  words: {
    failed: 'Слова не завантажилися.',
    retry: 'Спробувати ще',
  },
  ready: {
    turnOf: 'Хід команди',
    /** First circle: whoever takes the phone learns which team they are. */
    take: 'Беріть телефон: це ваша команда.',
    rule: 'Не кажіть саме слово, спільнокореневі й переклад. Суперник поруч стежить.',
    rotate: 'Пояснюйте по черзі.',
    reached: { one: 'Є {n} бал! Дограємо коло.', few: 'Є {n} бали! Дограємо коло.', many: 'Є {n} балів! Дограємо коло.', other: 'Є {n} бала! Дограємо коло.' },
    extra: 'Додаткове коло',
    scores: 'Рахунок',
    soundOff: 'Звук вимкнено. Увімкнути',
    start: 'Почати хід',
    turnScreen: 'Поверніть екран до себе',
    cancelCount: 'Торкніться, щоб скасувати',
  },
  turn: {
    pause: 'Пауза',
    word: 'Слово: {word}',
    secondsLeft: 'Залишилося: {n} с',
    ok: 'Вгадали',
    skip: 'Пропуск',
    minus: '−1',
    /** Announced to screen readers only. */
    over: 'Час вийшов',
    covered: 'Пауза',
    coveredLeft: 'Ще {n} с',
    resume: 'Продовжити',
  },
  last: {
    title: 'Час! Вгадують усі',
    who: 'Хто вгадав?',
    nobody: 'Ніхто',
  },
  review: {
    /** Total of the turn for screen readers; the figure stands next to the team's name. */
    total: 'За хід: {n}',
    hint: 'Помилка? Торкніться слова.',
    empty: 'Жодного слова за хід.',
    change: '{word}: {mark}. Змінити',
    changed: 'змінено',
    late: 'не встигли',
    lastWord: 'для всіх',
    nobody: 'ніхто',
    next: 'Далі: {name}',
    result: 'Підсумок',
  },
  end: {
    win: 'Перемога',
    score: 'Рахунок',
    unequal: 'Коло не дограно.',
    again: 'Ще раз',
    list: 'Список слів',
  },
  menu: {
    title: 'Меню гри',
    open: 'Меню гри',
    list: 'Назад до списку слів',
    finish: 'Завершити зараз',
    finishTitle: 'Завершити гру?',
    finishBody: 'Покажемо рахунок, який є.',
    /** From a paused turn. */
    finishBodyTurn: 'Цей хід не зарахується.',
    finishYes: 'Завершити',
    finishNo: 'Грати далі',
    exit: 'До меню',
    leaveTitle: 'Вийти з гри?',
    leaveBody: 'Її можна продовжити.',
    leaveStay: 'Грати далі',
    ended: 'Гри немає.',
  },
  rules: {
    title: 'Правила',
    sections: {
      turn: {
        h: 'Хід',
        p: 'Одна людина бере телефон і пояснює слова своїй команді, поки йде час. Вгадали — торкніться «Вгадали», і з’явиться наступне. Не виходить — «Пропуск». Щоразу пояснює інша людина.',
      },
      forbidden: {
        h: 'Чого не можна',
        p: 'Казати саме слово, спільнокореневі, переклад іншою мовою, показувати на предмет. Жести й звуки можна. Обмовилися — «Пропуск».',
      },
      counts: {
        h: 'Коли вгадано',
        p: 'Потрібне саме це слово; число й відмінок не важать. У вислові мають прозвучати всі слова.',
      },
      watch: {
        h: 'Хто стежить',
        p: 'Хтось із суперників сідає поруч, дивиться в екран і зупиняє, якщо чує заборонене. Останнє слово ця людина не вгадує.',
      },
      points: {
        h: 'Бали',
        p: 'Вгадане слово — плюс один, пропуск — мінус один, але за хід не буває менше нуля. Після ходу список слів бачать усі: помилку можна виправити дотиком.',
      },
      last: {
        h: 'Останнє слово',
        p: 'Коли час вийшов, слово на екрані ще 15 секунд вгадують усі команди. Бал отримує та, яку почули першою. Водночас — ніхто.',
      },
      end: {
        h: 'Кінець',
        p: 'Коли хтось набрав потрібні бали, коло дограють, щоб усі мали порівну ходів. Перемагає найбільший рахунок, а при нічиїй лідери грають ще коло.',
      },
    },
  },
};
