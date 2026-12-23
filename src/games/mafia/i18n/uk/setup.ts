/** The setup screen: the game said in clauses ({value} opens a sheet), and the sheets. */
export const setup = {
  title: 'Нова гра',
  /** With a no-break space. */
  defaultName: '№\u00a0{n}',
  tooFew: 'Потрібно щонайменше {n} гравців.',
  tooMany: 'Не більше {n} гравців.',
  startFailed: 'Не вдалося роздати ролі.',
  deal: 'Роздати ролі',
  done: 'Готово',
  blockerFew: 'Позначте щонайменше {n} гравців.',

  sayMafia: 'Серед нас {value}',
  mafia1: 'один мафіозі',
  mafia2: 'двоє мафіозі',
  mafia3: 'троє мафіозі',
  mafia4: 'четверо мафіозі',
  mafiaMany: '{n} мафіозі',
  andManiac: '{mafia} і маніяк',
  comfort: 'Цікавіше, коли вас більше.',

  sayRoles: 'У грі {value}',
  sayNoRolesValue: 'лише мафія й мирні',
  listJoin: ', ',
  listMore: '{names} та ще {n}',
  skipped: 'Не вмістилися: {names}',

  sayHost: 'Гру веде {value}, без ролі',
  sayHostValue: 'хтось із вас',
  sayHostVoice: 'Команди вночі читає телефон.',
  sayPhone: 'Гру веде {value}, грають усі',
  sayPhoneValue: 'телефон',
  bigGroup: 'Для такої компанії краще живий ведучий.',

  sayTimer: 'Удень говоримо {value}',
  sayNoTimerValue: 'без таймера',

  sayRules: 'Правила {value}',
  sayRulesValue: 'звичайні',
  sayFirstNight: 'Мафія стріляє {value}',
  sayFirstNightValue: 'вже першої ночі',
  sayClosed: 'Ролі вибулих {value}',
  sayClosedValue: 'таємні до кінця',
  sayNoLastWord: 'Вибулі йдуть {value}',
  sayNoLastWordValue: 'без останнього слова',

  sayNames: 'Грають {value}',
  sayNoNames: 'Граємо {value}',
  sayNoNamesValue: 'без імен',
  hostNotCounted: 'Ведучого не рахуйте: він без ролі.',

  // Mafia
  mafiaTitle: 'Скільки мафії',
  mafiaAuto: 'Радимо: {n}',
  mafiaManual: 'Самі',
  mafiaStepper: 'мафія',
  mafiaMost: 'Більше не можна: місто програє майже одразу.',
  maniacSeat: 'Одне з цих місць займає маніяк.',

  // Roles
  rolesTitle: 'Ролі',
  why: {
    players: 'від {min} гравців',
    family: 'потрібно двоє в мафії',
    maniacSeat: 'потрібно щонайменше двоє в мафії',
    needsCommissar: 'потрібен комісар',
    tooMany: 'забагато ролей для {n} гравців',
  },
  notNow: 'Поки не в грі: {why}',

  // Host
  hostTitle: 'Хто веде',
  hostHost: 'Ведучий',
  hostHostHint: 'Одна людина не грає: веде ніч і бачить усі ролі.',
  hostPhone: 'Телефон',
  hostPhoneHint: 'Грають усі. Телефон лежить посередині й говорить, хто прокидається.',
  voice: 'Телефон читає команди',
  voiceHint: 'Ведучий лише відмічає, кого вибрали.',

  // The day
  timerTitle: 'Скільки говоримо вдень',
  timerOff: 'Без таймера',
  timerAuto: 'Радимо: {n} хв',
  timerManual: 'Свій час',
  timerStepper: 'хвилини',

  // Variants
  rulesTitle: 'Правила',
  firstNightKill: 'Убивство першої ночі',
  firstNightKillHint: 'Гра починається з ночі, і мафія стріляє вже тоді.',
  closed: 'Закрита гра',
  closedHint: 'Ролі вибулих не відкривають до кінця.',
  lastWord: 'Останнє слово',
  lastWordHint: 'Хто вибуває, має пів хвилини наостанок.',
};
