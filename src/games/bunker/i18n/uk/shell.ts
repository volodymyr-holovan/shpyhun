/**
 * What the menu and the game's own state say. The rest of the game's words come with its screens
 * (../index.ts), so the first page of the app stays light. tests/unit/texts.test.ts watches the border.
 */
export const shell = {
  title: 'Бункер',
  description: 'Місць у бункері лише на половину. Переконайте решту, що ви потрібні.',
  logic: {
    /** «Вік і тіло»: «Жінка, 34 роки, лівша». */
    body: '{sex}, {age}, {detail}',
    sexM: 'Чоловік',
    sexF: 'Жінка',
    age: { one: 'рік', few: 'роки', many: 'років', other: 'року' },
    /** A seat number with a no-break space: «№ 7». */
    seat: '№ {seat}',
    /** «Оля, лікарка». */
    withProfession: '{who}, {profession}',
    listSep: ', ',
    untitledModule: 'Набір без назви',
  },
  modules: {
    base: 'Базовий',
    adult: '16+',
  },
  setup: {
    tooFew: 'Позначте щонайменше {min} гравців, які грають сьогодні.',
    loading: 'Дістаємо картки…',
    dealFailed: 'Не вдалося роздати досьє.',
  },
};
