/** Ukrainian UI text of «Зайвий художник» (namespace `artist`). Concept: docs/concepts/13-artist.md. */
export const artist = {
  title: 'Зайвий художник',
  description: 'Усі малюють те саме, кожен по одній лінії. А один не знає, що саме.',

  home: {
    rules: 'Правила',
    /** Where an unfinished game stopped, after «Незавершена гра.». */
    resumeDeal: 'Картку подивилися {current}\u00a0із\u00a0{total}.',
    resumeDraw: 'Намальовано ліній: {current}\u00a0із\u00a0{total}.',
    resumeTalk: 'Малюнок готовий. Лишилося знайти зайвого.',
    resumeVote: 'Лишилося відкрити відповіді.',
  },

  /** The setup is said: a clause to a line, {value} is underlined and opens a sheet. */
  setup: {
    title: 'Нова гра',
    sayOdd: 'Серед нас {value}',
    odd1: 'один зайвий',
    odd2: 'двоє зайвих',
    odd3: 'троє зайвих',
    sayLaps: 'Малюємо {value}',
    laps1: 'по одній лінії',
    laps2: 'по дві лінії',
    laps3: 'по три лінії',
    sayAny: 'Загадуємо {value}',
    sayAnyValue: 'будь-що',
    /** {value}: «Тварини», «Їжа» та ще 3. */
    sayThemes: 'Загадуємо з тем {value}',
    sayTheme: 'Загадуємо з теми {value}',
    themeName: '«{name}»',
    listJoin: ', ',
    listMore: '{names} та ще {n}',
    sayNoNames: 'Граємо {value}',
    sayNoNamesValue: 'без імен',
    sayNames: 'Грають {value}',
    sayOneName: 'Грає {value}',

    /** {min}: the least the game needs. */
    tooFew: 'Позначте щонайменше {min} гравців, які грають сьогодні.',
    addNames: 'Додайте імена: для гри потрібно щонайменше {min}.',
    deal: 'Роздати картки',
    done: 'Готово',

    oddTitle: 'Скільки зайвих',
    auto: 'Радимо: {n}',
    /** {n}: players needed for two odd ones. */
    oddNeeds: 'Для двох зайвих потрібно щонайменше {n} гравців.',
    oddHint: 'Вони не знають одне одного. Досить знайти одного.',
    lapsTitle: 'Скільки ліній малює кожен',
    lapsHint: 'Що менше гравців, то більше ліній варто малювати.',
    themesTitle: 'Що загадуємо',
    themesAll: 'Увімкнути всі',
    themesNone: 'Вимкнути всі',
    themesOn: { one: 'У грі {n} тема', few: 'У грі {n} теми', many: 'У грі {n} тем', other: 'У грі {n} теми' },
    /** All of them switched off. */
    themesAny: 'Нічого не вибрано, тож загадуємо будь-що',
    /** Subjects in a theme, for the line under its name: «Жирафа, Слон, Равлик…». */
    themeSome: '{words}…',
  },

  card: {
    open: 'Відкрити картку',
    /** The word of whoever does not know the subject, in place of it. */
    odd: 'Зайвий',
    /** The same line on every card. */
    theme: 'Тема: {theme}',
    hintKnows: 'Намалюй лінію так, щоб свої зрозуміли, а зайвий — ні.',
    hintOdd: 'Ти не знаєш, що малюють усі. Малюй так, ніби знаєш.',
    hidden: 'Картку сховано. Якщо відкриєте ще раз, усі побачать, що ви дивилися двічі.',
    again: 'Глянути ще раз',
    passAria: 'Сховати картку й передати. Далі {name}',
    hideAria: 'Сховати картку й почати малювати',
  },

  draw: {
    /** Over the name of the player whose turn it is. */
    who: 'Малює',
    /** In the top band: the theme and the line's number. */
    count: '{theme}. Лінія {n}\u00a0із\u00a0{total}',
    /** On the empty sheet, until the first line. */
    hint: 'Одна лінія, не відриваючи пальця',
    erase: 'Стерти',
    pass: 'Передати',
    passSub: 'далі {name}',
    passAria: 'Лишити лінію й передати. Далі {name}',
    finish: 'Готово',
    finishSub: 'і показати всім',
    /** Screen reader: the drawing. {lines}: "7 ліній". */
    sheet: 'Малюнок, {lines}',
    sheetEmpty: 'Чистий аркуш',
    lines: { one: '{n} лінія', few: '{n} лінії', many: '{n} ліній', other: '{n} лінії' },
  },

  talk: {
    title: 'Хто тут зайвий?',
    titleMany: 'Хто тут зайві?',
    /** Under the title: how to see whose line is whose. */
    note: 'Торкніться лінії або імені: побачите, хто що малював.',
    looks: 'Дивилися картку ще раз: {list}',
    names: 'Хто малював',
    /** A player's slip. {lines}: "2 лінії". */
    slip: '{name}, {lines}',
    vote: 'Голосуємо',
  },

  vote: {
    title: 'Раз, два, три: хто зайвий?',
    titleMany: 'Раз, два, три: хто зайві?',
    odd: 'Зайвий',
    oddMany: 'Зайві',
    word: 'Слово',
    openOdd: 'Відкрити, хто зайвий',
    openWord: 'Відкрити слово',
    /** The odd one is open, the word still closed: the last guess. */
    canGuess: 'Зайвий художнику, що ми малювали?',
    canGuessMany: 'Зайві художники, що ми малювали?',
    wordFirst: 'То хто зайвий?',
    wordFirstMany: 'То хто зайві?',
    back: 'Ще поговоримо',
  },

  end: {
    /** Over the drawing, where only the odd one's lines are left in colour. */
    title: 'Ось лінії зайвого',
    titleMany: 'Ось лінії зайвих',
    replay: 'Показати, як малювали',
    people: 'Хто грає',
    setup: 'Як граємо',
    again: 'Ще раунд',
  },

  menu: {
    title: 'Меню гри',
    ended: 'Гру завершено',
    toHome: 'На початок',
    myCard: 'Моя картка',
    whose: 'Чия картка?',
    takeBack: 'Стерти попередню лінію',
    takenBack: 'Лінію стерто. Знову малює {name}.',
    skip: 'Пропустити чергу',
    redeal: 'Роздати ще раз',
    redealTitle: 'Роздати ще раз?',
    redealText: 'Буде нове слово, а малюнок зникне.',
    redealt: 'Роздаємо спочатку, з першого гравця.',
    cancel: 'Скасувати',
    people: 'Змінити гравців',
    exit: 'Вийти з гри',
  },

  /** A room: everybody on their own device. */
  online: {
    /** A member without a typed name, by join order. */
    player: 'Гравець {n}',
    shareText: 'Код кімнати «Зайвого художника»: {code}',
    needPlayers: 'Потрібно від {min} до {max} гравців на зв’язку.',
    ready: 'Картку подивилися {ready}\u00a0із\u00a0{total}',
    start: 'Почати без них',
    /** Over the name of whoever draws, when their phone is gone. */
    whoAway: 'Малює, але зараз офлайн',
    /** On the drawer's own phone, one under the other. */
    yourTurn: 'Твоя черга',
    draw: 'Малюй',
    ballot: 'Голосуй: хто зайвий?',
    voted: 'Проголосували {n}\u00a0із\u00a0{total}',
    voteHint: 'Торкнись імені або лінії',
    notSelf: 'За себе голосувати не можна',
    vote: 'Голосую: {name}',
    voteChange: 'Змінити голос: {name}',
    myVote: 'Твій голос: {name}',
    count: 'Рахуємо голоси',
    /** The count. */
    most: 'Найбільше голосів: {name}',
    tie: 'Голоси порівну',
    nobody: 'Ніхто не голосував',
    again: 'Голосуємо ще раз',
    openOddMany: 'Відкрити, хто зайві',
    /** A player's slip once the votes are counted. {votes}: "2 голоси". */
    slip: '{name}, {votes}',
    votes: { one: '{n} голос', few: '{n} голоси', many: '{n} голосів', other: '{n} голосу' },
    toLobby: 'До кімнати',
    toLobbyTitle: 'Закінчити раунд?',
    toLobbyBody: 'Малюнок зникне, а всі залишаться в кімнаті.',
  },

  rules: {
    title: 'Правила',
    sections: {
      gist: {
        h: 'Про що гра',
        p: 'Усі, крім зайвого, знають, що малюють. Зайвий знає тільки тему. Разом виходить один малюнок, а потім усі шукають зайвого.',
      },
      deal: {
        h: 'Картки',
        p: 'Телефон іде по колу. Кожен відкриває свою картку, читає й тисне «Передати». Решта в цей час не дивиться.',
      },
      line: {
        h: 'Одна лінія',
        p: 'За один хід малюємо одну лінію, не відриваючи пальця. Не подобається — «Стерти» й намалюйте ще раз, поки не передали телефон. Літер і цифр не малюємо й не кажемо, що це.',
      },
      how: {
        h: 'Як малювати',
        p: 'Надто точна лінія підкаже зайвому слово. За надто дивну запідозрять вас.',
      },
      vote: {
        h: 'Голосування',
        p: 'Коли малюнок готовий, поговоріть: чия лінія ні до чого? На рахунок три всі показують на того, кого підозрюють. Порівну? Поговоріть ще й покажіть знову, уже тільки на тих, у кого порівну. Знову порівну — зайвий утік.',
      },
      win: {
        h: 'Хто переміг',
        p: 'Не знайшли зайвого — переміг він. Знайшли — він має одну спробу назвати слово. Назвав — усе одно переміг, не назвав — перемогли решта.',
      },
      two: {
        h: 'Коли зайвих кілька',
        p: 'Вони не знають одне одного. Досить знайти одного, а спроба назвати слово в них одна на всіх.',
      },
      forgot: {
        h: 'Забули слово',
        p: 'У меню гри є «Моя картка». Телефон покаже всім, хто дивився ще раз.',
      },
    },
  },
};
