/**
 * The game screen. Names of players stay in the nominative and never meet a verb with a gender:
 * «Вибуває Оля», «Гру залишає № 5».
 */
export const game = {
  /** The game screen opened with no game in progress. */
  ended: 'Гру завершено',
  toHome: 'На початок',
  menu: 'Меню гри',
  undo: 'Скасувати останній крок',

  card: {
    /** Above the role, the same on every card. */
    forYou: '{name}, це лише тобі',
    family: 'Твоя сім’я: {names}.',
    familyAlone: 'Спільників у тебе немає.',
    donMark: '{name} (дон)',
    shooterYou: 'Ціль показуєш ти.',
    shooterIs: 'Ціль показує {name}.',
    commissarIs: 'Комісар: {name}.',
    sergeantIs: 'Твій сержант: {name}.',
    loverIs: 'Твоє кохання: {name}.',
  },

  deal: {
    count: '{index} із {total}',
    countLabel: 'Гравець {index} із {total}',
    hintOthers: 'Решта — не дивіться.',
    /** The first cover of a game without names. */
    seatsHint: 'Далі телефон іде за годинниковою стрілкою.',
    hintHidden: 'Роль сховано. Якщо відкриєте ще раз, усі потім побачать, що ви дивилися двічі.',
    open: 'Відкрити роль',
    again: 'Глянути ще раз',
    passWord: 'Передати',
    passSub: 'далі {name}',
    passAria: 'Сховати роль і передати. Далі {name}',
    hideWord: 'Сховати',
    hideSub: 'і на стіл',
    hideAria: 'Сховати роль і покласти телефон на стіл',
    toHostSub: 'і ведучому',
    toHostAria: 'Сховати роль і віддати телефон ведучому',
    /** Public, on every day: who opened their card more than once. */
    rechecks: 'Роль дивилися ще раз: {list}',
    recheckOne: '{name} ×{n}',
  },

  handoff: {
    title: 'Віддайте телефон ведучому',
    lead: 'Тепер на ньому всі ролі.',
    start: 'Почати',
  },

  /** The ⋯ menu. */
  more: {
    title: 'Меню гри',
    myRole: 'Моя роль',
    left: 'Хтось пішов',
    table: 'Стіл ведучого',
    takeover: 'Вибулий веде далі',
    redeal: 'Роздати ще раз',
    people: 'Змінити гравців',
    pause: 'Вийти, гра почекає',
    quit: 'Завершити гру',
    go: 'Грати далі',
    redealTitle: 'Роздати ще раз?',
    redealBody: 'Ця гра закінчиться, ролі будуть нові.',
    redealt: 'Роздаємо спочатку, з першого гравця.',
    redealFailed: 'Не вдалося роздати ще раз.',
    quitTitle: 'Завершити гру?',
    quitBody: 'Місто не встигло знайти всіх, тож перемагають ті, кого воно шукало. Ролі відкриються всім.',
    /** Before anybody has played: nothing to count. */
    quitDeal: 'Ролі зникнуть.',
    quitYes: 'Завершити й відкрити ролі',
    no: 'Ні',
  },

  left: {
    who: 'Хто пішов?',
    ask: '{name} більше не грає?',
    /** An open game: like every death. */
    body: 'Роль дізнаються всі.',
    bodyClosed: 'Роль лишиться таємною до кінця гри.',
    yes: 'Так, граємо далі без цього гравця',
    /** Said after that; a lover may have followed. */
    gone: 'Гру залишає {name}',
    goneMany: 'Гру залишають {names}',
    ok: 'Далі',
  },

  recheck: {
    who: 'Чия роль?',
    note: 'Усі побачать, хто дивився ще раз.',
    hint: 'Дивиться лише {name}, решта відвертається.',
    hide: 'Сховати',
    cancel: 'Не дивитися',
    done: 'Готово',
  },

  takeover: {
    who: 'Хто веде далі?',
    hint: 'Дивиться лише {name}. Далі ви бачите всі ролі й ведете гру до кінця.',
    open: 'Відкрити ролі',
    cancel: 'Хай веде телефон',
  },

  table: {
    open: 'Стіл',
    title: 'Стіл ведучого',
    ask: 'Показати всі ролі?',
    askBody: 'Дивитися може лише ведучий.',
    show: 'Показати',
    lover: 'закохані',
    alibi: 'алібі',
  },

  night: {
    title: 'Ніч {n}',
    acquaintance: 'Ніч знайомства',
    placePhone: 'Покладіть телефон посередині столу. Почули свою роль — розплющте очі й виберіть на екрані.',
    hostTimed: 'Команди читає телефон. Лишається відмічати, кого вибрали.',
    begin: 'Почати ніч',
    pause: 'Пауза',
    pausedTitle: 'Ніч на паузі',
    pausedLead: 'Заплющте очі. Останній хід почнеться спочатку.',
    resume: 'Усі сплять',
    confirm: 'Підтвердити',
    change: 'Змінити',
    /** The step started over, and this role had already had its answer. */
    checked: 'Цієї ночі перевірка вже була',
    accepted: 'Прийнято',
    left: 'Ще {n} с',
    lovers: 'Закохані',
    deadRole: 'Роль вибула, але однаково витримайте паузу.',
    hiddenForHost: 'Екран ведучого',
    showForHost: 'Показати',
    next: 'Далі',
    isMafia: 'Мафія',
    notMafia: 'Не мафія',
    isCommissar: 'Це комісар',
    notCommissar: 'Не комісар',
    sameTeam: 'Одна команда',
    diffTeam: 'Різні команди',
    ask: {
      kill: 'Кого вбиваєте?',
      killAlone: 'Кого вбиваєш?',
      heal: 'Кого лікуєш?',
      guard: 'Кого охороняєш?',
      visit: 'До кого йдеш?',
      check: 'Кого перевіряєш?',
      compare: 'Яких двох порівнюєш?',
      link: 'Кого закохуєш?',
      cover: 'Кого підозрюєш?',
    },
  },

  morning: {
    /** Followed by the name, or by several. */
    died: 'Цієї ночі гине',
    diedMany: 'Цієї ночі гинуть',
    nobodyDied: 'Цієї ночі ніхто не загинув',
    /** Followed by the name. */
    out: 'Гру залишає',
    outMany: 'Гру залишають',
    nobodyOut: 'Місто нікого не вигнало',
    roleHidden: 'Роль таємна',
    lovers: 'Закохані не можуть одне без одного.',
    suicideWon: 'Самогубець домігся свого: це його особиста перемога.',
    goesOn: 'Гра триває.',
    lastWord: 'Останнє слово',
    kamikaze: 'Кого {name} забирає з\u00a0собою?',
    kamikazeConfirm: 'Забрати',
    kamikazeTake: 'Забрати: {name}',
    next: 'Далі',
    toDay: 'Починаємо день',
    toNight: 'Настає ніч',
    toWinner: 'Хто переміг?',
  },

  day: {
    title: 'День {n}',
    question: 'Хто з\u00a0вас мафія?',
    clockLabel: 'Час дня',
    start: 'Запустити таймер',
    pause: 'Пауза',
    resume: 'Далі',
    addMinute: '+1 хв',
    addMinuteAria: 'Додати хвилину',
    over: 'Час вийшов',
    vote: 'Голосуємо',
    /** The picture of the town, for a screen reader. */
    living: { one: 'У місті {n} живий', few: 'У місті {n} живі', many: 'У місті {n} живих', other: 'У місті {n} живих' },
  },

  vote: {
    title: 'Кого виганяє місто?',
    back: 'Ще поговоримо',
    out: 'Вибуває {name}',
    /** The same button before anybody is chosen. */
    outNobody: 'Вибуває…',
    nobody: 'Ніхто',
    tieRule: 'Порівну? Хай бороняться.',
    alibi: '{name} має алібі, вигнати не можна.',
    alibiMark: 'алібі',
    count: 'Порахувати руки',
    pick: 'Без підрахунку',
    countTitle: 'Скільки рук?',
    /** Hands that are still down: they are votes for nobody. */
    down: 'Не піднято: {n}',
    hands: 'Руки за {name}',
    nobodyOut: 'Ніхто не вибуває',
    toDefence: 'Порівну, хай виправдаються',
    defence: 'Виправдання',
    revote: 'Голосуємо ще раз',
  },

  end: {
    town: 'Перемогли мирні жителі',
    mafia: 'Перемогла мафія',
    maniac: 'Переміг маніяк',
    draw: 'Нічия: у\u00a0місті нікого',
    suicideToo: 'Самогубець теж переміг: {name}',
    again: 'Ще гра',
    people: 'Хто грає',
    story: 'Як усе було',
  },

  /** «Як усе було»: what each role did, night by night. {a}, {b} are players. */
  story: {
    quietNight: 'Ніхто не загинув',
    quietDay: 'Місто нікого не вигнало',
    cupid: 'Купідон закохує: {a} і {b}',
    courtesan: 'Путана йде в гості: {a}',
    mafia: 'Мафія стріляє: {a}',
    don: 'Дон перевіряє: {a}',
    maniac: 'Маніяк нападає: {a}',
    doctor: 'Лікар лікує: {a}',
    bodyguard: 'Охоронець береже: {a}',
    commissar: 'Комісар перевіряє: {a}',
    sergeant: 'Сержант перевіряє: {a}',
    journalist: 'Журналіст порівнює: {a} і {b}',
    /** Added to a check: «Комісар перевіряє: № 2, це мафія». */
    isMafia: '{line}, це мафія',
    notMafia: '{line}, не мафія',
    isCommissar: '{line}, це комісар',
    notCommissar: '{line}, не комісар',
    same: '{line}, одна команда',
    differ: '{line}, різні команди',
    out: {
      mafia: 'Гине від мафії: {name}',
      maniac: 'Гине від маніяка: {name}',
      lover: 'Іде слідом за коханням: {name}',
      courtesan: 'Гине разом із путаною: {name}',
      kamikaze: 'Камікадзе забирає: {name}',
      vote: 'Місто виганяє: {name}',
      left: 'Виходить із гри: {name}',
    },
  },
};
