/**
 * Ukrainian UI text: spy.setup. The setup is said: one short clause to a line, {value} is the part
 * that can be changed (underlined), and the whole line opens its sheet.
 */
export const setup = {
  title: 'Нова гра',

  /** «Серед нас один шпигун». */
  saySpies: 'Серед нас {value}',
  spies1: 'один шпигун',
  spies2: 'два шпигуни',
  spies3: 'три шпигуни',
  spies4: 'чотири шпигуни',
  sayWords: 'Називаємо {value}',
  sayWordsValue: 'асоціації',
  sayQuestions: 'Ставимо {value}',
  sayQuestionsValue: 'запитання',
  /** «Схоже слово»; {value}. */
  sayNear: 'У шпигуна {value}',
  sayNearMany: 'У шпигунів {value}',
  sayNearValue: 'схоже слово',
  sayNoTimer: 'Раунд {value}',
  sayNoTimerValue: 'без таймера',
  /** {value}: "6 хвилин". */
  sayTimer: 'Раунд триває {value}',
  /** {value}: "«Класика»", "«Класика», «Їжа»", "«Класика», «Їжа» та ще 2". */
  saySet: 'Загадуємо з набору {value}',
  saySets: 'Загадуємо з наборів {value}',
  sayNoSets: 'Набір {value}',
  sayNoSetsValue: 'не вибрано',
  setsJoin: ', ',
  setsMore: '{names} та ще {n}',
  setName: '«{name}»',
  sayNoNames: 'Граємо {value}',
  sayNoNamesValue: 'без імен',
  /** {value}: "Олена, Тарас та ще 4". */
  sayNames: 'Грають {value}',
  /** The same with one name in the list. */
  sayOneName: 'Грає {value}',
  /** Changed rules, each on its own line, so nothing is on silently. */
  sayTheme: 'Шпигун {value}',
  sayThemeValue: 'знає набір',
  sayKnow: 'Шпигуни {value}',
  sayKnowValue: 'знають одне одного',
  sayNoCheck: 'Роль {value}',
  sayNoCheckNear: 'Слово {value}',
  sayNoCheckValue: 'дивимося лише раз',

  /** {min}: the minimum number of players (the noun stays in this form). */
  blockerMinPlayers: 'Позначте щонайменше {min} гравців, які грають сьогодні.',
  /** The list itself is shorter than that. */
  blockerAddNames: 'Додайте імена: для гри потрібно щонайменше {min}.',
  blockerNoModules: 'Виберіть хоча б один набір.',
  blockerTooFewLocations: 'Потрібно щонайменше дві локації. Додайте ще набір.',
  dealFailed: 'Не вдалося роздати ролі.',
  dealButton: 'Роздати ролі',
  dealButtonNear: 'Роздати слова',
  done: 'Готово',

  modeSheetTitle: 'Як граємо',
  modeLabel: 'Режим гри',
  modeWords: 'Асоціації',
  modeQuestions: 'Запитання',
  modeWordsHint: 'По колу кожен каже одне слово про локацію.',
  modeQuestionsHint: 'Гравці ставлять одне одному запитання про локацію.',
  modeNear: 'Схоже слово',
  modeNearHint: 'Слово є в кожного, та в шпигуна трохи інше. Хто шпигун, не знає навіть він.',
  extraRules: 'Домовленості',
  spyKnowsThemeLabel: 'Шпигун знає набір',
  spyKnowsThemeHint: 'На його картці написано, з якого набору локація.',
  spyKnowsThemeNeedsModules: 'Діє, коли вибрано два набори або більше.',
  spiesKnowEachOtherLabel: 'Шпигуни знають одне одного',
  spiesKnowEachOtherHint: 'Кожен шпигун бачить імена інших.',
  spiesKnowEachOtherNeedsSpies: 'Діє, коли шпигунів двоє або більше.',
  allowRecheckLabel: 'Роль можна глянути ще раз',
  allowRecheckLabelNear: 'Слово можна глянути ще раз',
  allowRecheckHint: 'Посеред раунду. Телефон покаже всім, хто це був.',

  spiesTitle: 'Скільки шпигунів',
  spiesAuto: 'Радимо: {n}',
  spiesManual: 'Виберемо самі',
  spiesStepperLabel: 'шпигуни',
  /** {n}: players needed for two spies (the noun stays in this form). */
  spiesTwoNeedPlayers: 'Для двох шпигунів потрібно щонайменше {n} гравців.',
  spiesRatio: 'Шпигунів завжди менше, ніж третина столу.',

  /** Two clocks, one per mode. */
  timerTitleWords: 'Час на асоціації',
  timerTitleQuestions: 'Час на запитання',
  timerLabel: 'Тривалість раунду',
  noTimer: 'Без таймера',
  timerAuto: 'Радимо: {n} хв',
  timerOwn: 'Свій час',
  minutesStepperLabel: 'хвилини',
  timerHintWords: 'Кола йдуть швидко, тож можна й без таймера.',
  timerHintQuestions: 'Радимо 6 хвилин на чотирьох і ще хвилину на кожних двох.',

  modulesSheetTitle: 'З чого загадуємо',
  /** {modules}: "2 набори"; {locations}: "48 локацій". */
  modulesTotal: '{modules}, {locations}',
  nothingSelected: 'Нічого не вибрано',
  /** Under the sets line when they hold very few locations; {locations}: "5 локацій". */
  fewLocations: 'Тут лише {locations}, шпигуну буде легко.',
  searchPlaceholder: 'Набір або локація',
  deselectAll: 'Зняти всі',
  selectAll: 'Узяти всі',
  nothingFound: 'Нічого не знайшлося.',
  manageModules: 'Змінити набори',
};
