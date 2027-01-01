/**
 * Online «Мафія»: every phone shows only its own role, so the phone speaks to one person («ти»). What is
 * the same on one phone (the card, the night's questions, the vote) is in game.ts and setup.ts.
 */
export const online = {
  /** Default name by join order. */
  player: 'Гравець {n}',
  /** Share-sheet text; {code} is a code such as «A7K3M». */
  shareText: 'Код кімнати «Мафії»: {code}',
  lobby: {
    needPlayers: 'Роздамо ролі, коли вас буде щонайменше {min}.',
    /** Enough people, but some phones have not said yet which version they run. */
    connecting: 'Ще з’єднуємо пристрої…',
    outdated: 'Треба оновити застосунок: {names}',
    sayNight: 'Ніч триває {value}',
    nightSeconds: '{n} секунд',
    nightTitle: 'Скільки триває ніч',
    nightShort: '{n} с',
    nightHint: 'Що більша компанія, то довша ніч.',
    sayVoice: 'Ведучий говорить {value}',
    sayNoVoice: 'Ведучий {value}',
    /** Where all the roles are during a game: said before anybody plays. */
    holders: 'Під час гри всі ролі зберігаються лише на двох пристроях: на тому, що веде гру, і на запасному.',
  },
  /** The recorded host. */
  voice: {
    title: 'Де говорить ведучий',
    all: 'На кожному пристрої',
    admin: 'Лише на пристрої адміна',
    off: 'Ніде',
    saidAll: 'на кожному пристрої',
    saidAdmin: 'лише на пристрої адміна',
    saidOff: 'мовчить',
    /** This phone's own mute, not the room's setting. */
    local: 'Ведучий говорить на цьому пристрої',
  },
  /** The game is locked: the phones that hold it are gone. */
  lock: {
    title: 'Гра чекає',
    waiting: 'Вона піде далі, коли повернеться {names}.',
    or: ' або ',
    abandon: 'Завершити гру',
    abandonConfirm: 'Завершити гру?',
    abandonBody: 'Усі повернуться до кімнати. Ролей ніхто не побачить.',
  },
  card: {
    myRole: 'Моя роль',
    hint: 'Тримай екран до себе.',
    close: 'Закрити',
    /** Everybody looks at their own phone. */
    seenCount: 'Подивилися {seen} із {total}',
    waitingFor: 'Чекаємо: {names}',
    start: 'Почати, не чекаючи',
    reDealt: 'Ролі роздали ще раз. Подивися нову.',
    /** Until the deal is safe on two phones. */
    dealing: 'Роздаємо ролі…',
    /** What the checks have shown so far. */
    notes: 'Що ти знаєш',
  },
  night: {
    /** The cover: the same on every phone, whatever its role. */
    cover: 'Відкрити мій хід',
    intro: 'Вибирають усі, навіть мирні. Тримай екран до себе.',
    ask: {
      compare: 'Кого порівнюєш?',
      compare2: 'З ким?',
      link2: 'А з ким?',
      trust: 'А кому довіряєш?',
    },
    refused: 'Цього гравця не можна',
    mine: 'Твій вибір: {names}',
    none: 'нікого',
    locked: 'Вибір зафіксовано',
    /** For the family: whom the shooter has picked, and what the others think. */
    target: 'Ціль: {name}',
    noTarget: 'Ціль ще не вибрано',
    suggested: 'Радять: {names}',
  },
  /** The morning opens with what the own night has shown, on every living phone. */
  result: {
    /** The cover: the same on every phone, whether the night has shown anything or not. */
    cover: 'Що дала ніч',
    open: 'Відкрити',
    lead: 'Це бачиш лише ти.',
    /** A check: «Тарас — мафія», «Тарас і Іра — одна команда» (the result in lower case). */
    one: '{name} — {res}',
    two: '{a} і {b} — {res}',
    linked: 'Закоханих вибрано',
    pair: 'Твоє кохання: {name}',
    sergeant: 'Комісар перевіряє: {name} — {res}',
    noTarget: 'Ціль не вибрано, ніхто не загине',
  },
  out: 'Ти поза грою',
  outLead: 'Мовчи до кінця гри.',
  spectator: 'Ти глядач',
  spectatorLead: 'Зайдеш у наступній грі.',
  lastWordMine: 'Твоє останнє слово',
  defenceMine: 'Твоє виправдання',
  morning: {
    kamikazeMine: 'Кого забираєш із\u00a0собою?',
    kamikazeOther: '{name} вибирає, кого забрати з\u00a0собою',
    toNight: 'Ніч через {n} с',
  },
  day: {
    title: 'Кого висуваєш?',
    lead: 'Голосуватимемо лише за висунутих.',
    /** Next to the name of somebody who will be on the vote. */
    named: 'висунуто',
    /** For those who are out. */
    nominees: 'Висунуто: {names}',
    noNominees: 'Ще нікого не висунуто.',
  },
  vote: {
    change: 'Можна передумати, доки не порахували.',
    cast: 'Проголосували {n} із {total}',
    close: 'Порахувати голоси',
    closeMissingTitle: 'Порахувати голоси?',
    closeMissing: { one: 'Не на зв’язку {n} гравець, без голосу.', few: 'Не на зв’язку {n} гравці, без голосів.', many: 'Не на зв’язку {n} гравців, без голосів.', other: 'Не на зв’язку {n} гравця, без голосів.' },
    ballots: 'Хто за кого',
    offline: 'Не на зв’язку: {names}',
  },
  admin: {
    title: 'Керування',
    pause: 'Пауза',
    resume: 'Продовжити',
    minute: '+1 хв',
    next: 'Далі',
    skip: 'Пропустити',
    endGame: 'Завершити гру',
    endConfirm: 'Завершити гру?',
    endBody: 'Місто не встигло знайти всіх, тож перемагають ті, кого воно шукало. Усі побачать усі ролі.',
    remove: 'Вивести з гри',
    removeConfirm: '{name} більше не грає?',
    removeBody: 'Пристрій лишиться в кімнаті глядачем.',
    /** The host moves to this phone (in a game: only to a phone that holds the roles). */
    makeHost: 'Перенести гру на цей пристрій',
    /** A spectator's phone takes the seat of a player who is not there. */
    reseat: 'Віддати місце у грі',
    reseatTitle: 'Чиє місце займає {name}?',
    reseatNone: 'Усі гравці на зв’язку.',
  },
  paused: 'Пауза',
  stopped: 'Гру завершено',
};
