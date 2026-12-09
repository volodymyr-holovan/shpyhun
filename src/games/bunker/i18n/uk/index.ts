/**
 * Ukrainian text of «Бункер» (namespace `bunker`). Not merged into src/i18n/catalog.ts yet: the
 * screens stage registers it. Only the copy the logic stage needs lives here so far.
 * Self-contained (no imports): scripts/check-content.mjs lints it with the war policy.
 * No gendered UI copy and no `.m`/`.f` key pairs (docs/concepts/09-bunker.md §8.4).
 */
export const bunker = {
  title: 'Бункер',
  description: 'Місць у бункері — половина. Переконайте решту, що ви потрібні.',
  cats: {
    profession: 'Професія',
    body: 'Вік і тіло',
    health: 'Здоров’я',
    hobby: 'Хобі',
    baggage: 'Багаж',
    fact: 'Факт',
    catastrophe: 'Катастрофа',
    feature: 'Особливість бункера',
    threat: 'Загроза',
  },
  logic: {
    /** «Вік і тіло»: «Жінка · 34 роки · лівша». */
    body: '{sex} · {age} · {detail}',
    sexM: 'Чоловік',
    sexF: 'Жінка',
    age: { one: 'рік', few: 'роки', many: 'років', other: 'року' },
    underground: 'Під землею: {years}',
    years: { one: 'рік', few: 'роки', many: 'років', other: 'року' },
    seat: '№ {seat}',
    untitledModule: 'Модуль без назви',
  },
  modules: {
    base: 'Базовий',
    adult: '16+',
    adultToggle: '16+ — шкідливі звички, кримінальне минуле, темніший гумор',
    shortfall: 'Замало «{cat}»: {have} з {need}',
  },
  setup: {
    quickHint: 'Гравців багато — є швидка гра.',
  },
  briefing: {
    guide: 'Місць — половина. Переконайте решту, що ви потрібні.',
  },
  round: {
    oneOut: 'У цьому раунді вибуває 1',
    noVote: 'Без голосування',
  },
  turn: {
    firstCard: 'Переконай усіх, що тебе варто взяти.',
  },
  excluded: {
    stillVotes: 'Голосує й далі.',
  },
  finale: {
    close: 'Розкажіть, як вам жилося під землею.',
  },
};
