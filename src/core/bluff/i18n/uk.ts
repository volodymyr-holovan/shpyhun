/** Ukrainian UI text the games of making things up have in common (namespace `bluff`). */
export const bluff = {
  points: { one: '{n} бал', few: '{n} бали', many: '{n} балів', other: '{n} бала' },
  /** What a turn has brought, beside a name. */
  plus: '+{n}',

  write: {
    open: 'Писати',
    again: 'Продовжити',
    /** On the cover. */
    hint: 'Решта не дивиться.',
    pass: 'Передати',
    passSub: 'далі {name}',
    passAria: 'Сховати й передати. Далі {name}',
    lastSub: 'далі читаємо разом',
  },

  read: {
    title: 'Читаємо вголос',
    vote: 'Голосуємо',
  },

  vote: {
    /** {name} of the one who is asked. */
    title: 'За що {name}?',
    all: 'Усі відповіли',
    back: 'Назад',
    open: 'Відкриваємо',
    /** Screen reader: a line of the list. */
    line: '{n}. {text}',
  },

  open: {
    /** Who voted for it: the answer to «За що Оля?». */
    believed: 'За це: {names}',
    whose: 'Хто це вигадав?',
    /** {names}: one author or two. */
    by: '{names}',
    nobody: 'За це ніхто',
    rest: 'Нікого не переконали',
    next: 'Далі',
    score: 'До балів',
  },

  score: {
    title: 'Бали',
    /** Screen reader: a line of the table. */
    line: '{name}: {points}, щойно {plus}',
  },

  end: {
    winner: 'Перемагає {name}',
    draw: 'Нічия: {names}',
    again: 'Ще раз',
    people: 'Хто грає',
    setup: 'Як граємо',
  },

  menu: {
    title: 'Меню гри',
    skip: 'Пропустити чергу',
    finish: 'Закінчити гру',
    /** After a change of players. */
    restart: 'Почати нову гру',
  },

  online: {
    needPlayers: 'Потрібно від {min} до {max} гравців на зв’язку.',
    start: 'Почати',
    give: 'Готово',
    ready: 'Готово {n} із {total}',
    go: 'Не чекати решти',
    /** Over the button with the number of the chosen one. */
    choose: 'Голосую за {n}',
    /** Beside one's own line. */
    mine: 'твоє',
    chosen: 'Твій вибір: {n}',
    finishTitle: 'Закінчити гру?',
    toLobby: 'До кімнати',
    toLobbyTitle: 'Закінчити гру?',
  },
};
