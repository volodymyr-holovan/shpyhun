/** Ukrainian UI text: core.people (who plays: the count or the names, one sheet for every game). */
export const people = {
  title: 'Хто грає',
  /** What a seat is called without a name; {n} is 1-based. */
  seat: 'Гравець {n}',
  /** aria-label of the count's stepper. */
  countLabel: 'гравці',
  /** Under the big count: tn('core.people.count', n, { bare: true }). */
  count: { one: 'гравець', few: 'гравці', many: 'гравців', other: 'гравця' },
  /** The same when the count comes from the list of names. */
  countNamed: { one: 'гравець зі списку', few: 'гравці зі списку', many: 'гравців зі списку', other: 'гравця зі списку' },
  useNames: 'Грати з іменами',
  useNamesHint: 'Інакше буде «Гравець 1», «Гравець 2».',
  namePlaceholder: 'Ім’я',
  newName: 'Ім’я нового гравця',
  add: 'Додати гравця',
  /** The empty list. */
  empty: 'Впишіть імена так, як сидите за столом: у цьому порядку піде телефон.',
  hint: 'Телефон іде в цьому порядку. Зніміть позначку з тих, кого сьогодні немає.',
  full: 'Список задовгий. Видаліть тих, хто вже не грає.',
  removed: '{name}: видалено',
  undo: 'Повернути',
  playsToday: '{name} грає сьогодні',
  rename: 'Нове ім’я',
  up: '{name}: вище',
  down: '{name}: нижче',
  remove: '{name}: видалити',
  order: 'Змінити порядок',
  orderDone: 'Порядок готовий',
  /** {n}: marked people; {min}: the least the game needs. */
  tooFew: 'Гравців: {n}. Потрібно щонайменше {min}.',
  /** {n}: marked people, {max}: the most the game seats. */
  tooMany: 'Позначено {n}, а грати можуть {max}. Візьмемо перших за списком.',
  done: 'Готово',
};
