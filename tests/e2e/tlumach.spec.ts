/**
 * Alias on one phone (docs/concepts/11-tlumach.md §10). The page's clock is Playwright's, so a
 * 60-second turn takes no time: `runFor` ticks every timer, `fastForward` jumps like a frozen page.
 */
import { expect, test, type Page } from '@playwright/test';
import { breathe } from './helpers';

test.use({ serviceWorkers: 'block' });

const KEY = 'shpyhun.v1.tlumach:';
const word = (p: Page) => p.locator('.tl-word .fit');
const ok = (p: Page) => p.getByRole('button', { name: 'Вгадали' });
const skip = (p: Page) => p.getByRole('button', { name: /^Пропуск/ });
const stored = (p: Page) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), `${KEY}game`);

async function open(page: Page, seed: Record<string, unknown> = {}): Promise<void> {
  await page.clock.install({ time: new Date('2026-12-22T20:00:00') });
  await page.goto('/');
  await page.evaluate(
    ([k, s]) => {
      localStorage.clear();
      for (const [name, v] of Object.entries(s as object)) localStorage.setItem(`${k as string}${name}`, JSON.stringify(v));
    },
    [KEY, seed] as const,
  );
  await page.goto('/');
  await page.locator('.game-tile--tlumach').click();
}

/** From the home screen to the first hand-over. */
async function newGame(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await page.getByRole('button', { name: 'Поїхали' }).click();
  await expect(page.getByText('Хід команди')).toBeVisible();
}

/** «Почати хід», the 3-second count, the word. */
async function begin(page: Page): Promise<void> {
  await page.clock.runFor(700); // the guard of the primary button
  await page.getByRole('button', { name: 'Почати хід' }).click();
  await expect(page.getByText('Поверніть екран до себе')).toBeVisible();
  await expect(word(page)).toHaveCount(0);
  await page.clock.runFor(2500);
  await expect(word(page)).toBeVisible();
  await page.clock.runFor(500);
}

async function answer(page: Page, n: number, how = ok): Promise<string[]> {
  const words: string[] = [];
  for (let i = 0; i < n; i++) {
    const w = (await word(page).textContent())!;
    words.push(w);
    await how(page).click();
    await expect(word(page)).not.toHaveText(w);
    await page.clock.runFor(300);
  }
  return words;
}

/** Runs the turn out, a second at a time: the clock also moves by itself, and the shared 15 seconds must not run off with it. */
async function untilTimeUp(page: Page): Promise<void> {
  const title = page.getByRole('heading', { name: 'Час! Вгадують усі' });
  for (let i = 0; i < 90 && !(await title.isVisible()); i++) await page.clock.runFor(1000);
  await expect(title).toBeVisible();
}

const game = (over: Record<string, unknown> = {}) => ({
  v: 1,
  teams: ['Їжаки', 'Комети'],
  scores: [0, 0],
  cfg: { sec: 60, target: 20, penalty: true, lastWord: 'all', levels: ['easy', 'normal'] },
  round: 1,
  order: [0, 1],
  pos: 0,
  extra: false,
  starter: 0,
  phase: 'ready',
  turn: null,
  early: false,
  back: null,
  ...over,
});

test('the shortest way to play: nothing to type, a whole turn, the shared last word, the score', async ({ page }) => {
  await open(page);
  await newGame(page);
  const team = (await page.locator('.tl-ready__name').textContent())!.trim();
  await begin(page);
  const said = await answer(page, 3);
  said.push(...(await answer(page, 1, skip)));
  expect(new Set(said).size).toBe(4);
  const last = (await word(page).textContent())!;
  await untilTimeUp(page);
  await expect(word(page)).toHaveText(last);
  // The other team takes it.
  const other = page.locator('.taker:not(.is-own):not(.taker--none)');
  const rival = (await other.textContent())!.trim();
  await other.click();
  await expect(page.locator('.tl-review__total')).toHaveText('+2');
  await expect(page.locator('.slip__word')).toHaveText([...said, last]);
  await page.clock.runFor(800);
  await page.getByRole('button', { name: `Далі ${rival}` }).click();
  await expect(page.locator('.tl-ready__name')).toHaveText(rival);
  const row = (name: string) => page.locator('.lane', { hasText: name }).locator('> .lane__n');
  await expect(row(team)).toHaveText('2');
  await expect(row(rival)).toHaveText('1');
});

test('the count shows no word and can be cancelled; a double tap neither cancels it nor eats a word', async ({ page }) => {
  await open(page);
  await newGame(page);
  await page.clock.runFor(700);
  const start = page.getByRole('button', { name: 'Почати хід' });
  await start.dblclick();
  const count = page.locator('.tl-count');
  await expect(count).toBeVisible();
  await page.clock.runFor(900);
  await count.click();
  await expect(start).toBeVisible();
  expect((await stored(page)).phase).toBe('ready');
  await page.clock.runFor(700);
  await start.click();
  await page.clock.runFor(2500);
  const first = (await word(page).textContent())!;
  // The thumb is still arriving: this tap is too early to be an answer.
  await ok(page).click();
  await expect(word(page)).toHaveText(first);
  await page.clock.runFor(500);
  // A bounce on a new word is ignored too.
  await ok(page).dblclick();
  expect((await stored(page)).turn.words).toHaveLength(1);
});

test('pause, blur and reload cover the word and keep the seconds; the same word comes back', async ({ page }) => {
  await open(page);
  await newGame(page);
  await begin(page);
  await answer(page, 1);
  const w = (await word(page).textContent())!;
  await page.clock.runFor(20_000);
  await page.getByRole('button', { name: 'Пауза' }).click();
  await expect(word(page)).toHaveCount(0);
  const left = (await page.locator('.timer__digits').textContent())!;
  await page.clock.runFor(120_000);
  await expect(page.locator('.timer__digits')).toHaveText(left);
  await page.getByRole('button', { name: 'Продовжити' }).click();
  await expect(word(page)).toHaveText(w);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(word(page)).toHaveCount(0);
  await page.clock.runFor(700);
  await page.getByRole('button', { name: 'Продовжити' }).click();
  await expect(word(page)).toHaveText(w);
  await page.reload();
  await expect(page.locator('.game-tile--tlumach')).toContainText('Незавершена гра');
  await page.locator('.game-tile--tlumach').click();
  await page.getByRole('button', { name: 'Продовжити' }).click();
  await expect(page.getByRole('heading', { name: 'Пауза' })).toBeVisible();
  await expect(word(page)).toHaveCount(0);
  await page.clock.runFor(700);
  await page.getByRole('button', { name: 'Продовжити' }).click();
  await expect(word(page)).toHaveText(w);
});

test('time the page was frozen for is not charged', async ({ page }) => {
  await open(page);
  await newGame(page);
  await begin(page);
  await page.clock.runFor(5000);
  await page.clock.fastForward(90_000);
  await expect(page.getByRole('heading', { name: 'Пауза' })).toBeVisible();
  const left = Number(await page.locator('.timer__digits').textContent());
  expect(left).toBeGreaterThanOrEqual(52);
  expect(left).toBeLessThanOrEqual(56);
});

test('with the last word off, a late tap neither scores nor skips the list', async ({ page }) => {
  // As a game was stored before 1.7.
  await open(page, { game: game({ cfg: { sec: 45, target: 20, penalty: true, lastForAll: false, levels: ['hard'] } }) });
  await page.getByRole('button', { name: 'Продовжити' }).click();
  await begin(page);
  await answer(page, 2);
  const box = (await ok(page).boundingBox())!;
  await page.clock.runFor(43_000);
  while (!(await page.locator('.tl-review').isVisible())) await page.clock.runFor(100);
  // «Далі» is now where «Вгадали» was.
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator('.slip').last()).toContainText('не встигли');
  await expect(page.locator('.tl-review__total')).toHaveText('+2');
  // It was called in time after all.
  await page.clock.runFor(800);
  await page.locator('.slip').last().click();
  await expect(page.locator('.tl-review__total')).toHaveText('+3');
});

test('the shared last word is covered after 15 seconds and the question stays', async ({ page }) => {
  await open(page);
  await newGame(page);
  await begin(page);
  await untilTimeUp(page);
  await page.clock.runFor(15_500);
  await expect(page.getByRole('heading', { name: 'Хто вгадав?' })).toBeVisible();
  await expect(word(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Ніхто' }).click();
  await expect(page.locator('.tl-review__total')).toHaveText('0');
});

test('the last word may belong to the team that is playing: did they or not, and the list turns it over', async ({ page }) => {
  await open(page, { game: game({ cfg: { sec: 45, target: 20, penalty: true, lastWord: 'own', levels: ['easy'] } }) });
  await page.getByRole('button', { name: 'Продовжити' }).click();
  await begin(page);
  const title = page.getByRole('heading', { name: 'Час! Останнє слово' });
  for (let i = 0; i < 60 && !(await title.isVisible()); i++) await page.clock.runFor(1000);
  await expect(page.locator('.taker')).toHaveText(['Вгадали', 'Не вгадали']);
  await page.clock.runFor(15_500);
  await expect(page.getByRole('heading', { name: 'Встигли вгадати?' })).toBeVisible();
  await page.getByRole('button', { name: 'Вгадали', exact: true }).click();
  const total = page.locator('.tl-review__total');
  await expect(total).toHaveText('+1');
  await page.clock.runFor(800);
  await page.locator('.slip').last().click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.slip').last()).toContainText('не встигли');
  await expect(total).toHaveText('0');
});

const words = (...m: string[]) => m.map((x, i) => ({ w: `слово${'абвгґдеє'[i]}`, m: x }));
const review = (over: Record<string, unknown> = {}, last: unknown = { w: 'кавун', to: 1 }) =>
  game({ phase: 'review', turn: { words: words('ok', 'ok', 'skip'), cur: '', left: 0, hidden: false, last }, ...over });

test('the list corrects itself: +1, −1, 0, the last word, and once more after «Далі»', async ({ page }) => {
  await open(page, { game: review() });
  await page.getByRole('button', { name: 'Продовжити' }).click();
  const total = page.locator('.tl-review__total');
  const row = page.locator('.slip').first();
  await page.clock.runFor(800);
  await expect(total).toHaveText('+1');
  await row.click();
  await expect(row).toContainText('−1');
  await expect(row).toContainText('змінено');
  await expect(total).toHaveText('0'); // a turn never costs points
  await row.click();
  await expect(total).toHaveText('0');
  await row.click();
  await expect(total).toHaveText('+1');
  await page.locator('.slip').last().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Їжаки' }).click();
  await expect(total).toHaveText('+2');
  await page.clock.runFor(800);
  await page.getByRole('button', { name: 'Далі Комети' }).click();
  await page.getByRole('button', { name: 'Меню гри' }).click();
  await page.getByRole('button', { name: 'Назад до списку слів' }).click();
  await expect(total).toHaveText('+2');
});

test('the circle is finished, a tie plays on, the winner is named, the rematch starts with the next team', async ({ page }) => {
  await open(page, { game: review({ scores: [19, 21], pos: 1, order: [1, 0], starter: 1 }, { w: 'кавун', to: 0 }) });
  await page.getByRole('button', { name: 'Продовжити' }).click();
  await page.clock.runFor(800);
  // 19 + 1 + 1 = 21: a tie.
  await page.getByRole('button', { name: 'Далі Комети' }).click();
  await expect(page.getByText('Нічия! Додаткове коло')).toBeVisible();
  await begin(page);
  await answer(page, 2);
  await page.clock.runFor(60_000);
  await page.clock.runFor(700);
  await page.getByRole('button', { name: 'Ніхто' }).click();
  await page.clock.runFor(800);
  await page.getByRole('button', { name: 'Далі Їжаки' }).click();
  await begin(page);
  await page.clock.runFor(61_000);
  await page.getByRole('button', { name: 'Ніхто' }).click();
  await page.clock.runFor(800);
  // A double tap on «Хто переміг?» must not land on «Ще гра».
  await page.getByRole('button', { name: 'Хто переміг?' }).dblclick();
  await expect(page.getByText('Перемога!')).toBeVisible();
  await expect(page.locator('.tl-end__name')).toHaveText('Комети');
  await expect(page.locator('.lane').first().locator('> .lane__n')).toHaveText('23');
  await page.clock.runFor(800);
  await page.getByRole('button', { name: 'Ще гра' }).click();
  await expect(page.locator('.tl-ready__name')).toHaveText('Їжаки');
  await expect(page.locator('.lane > .lane__n')).toHaveText(['0', '0']);
  // «Ще гра» keeps the settings.
  expect((await stored(page)).cfg).toMatchObject({ sec: 60, target: 20 });
});

test('ending by hand shows the score without a winner; leaving asks and keeps the game', async ({ page }) => {
  await open(page);
  await newGame(page);
  await begin(page);
  await page.goBack();
  await expect(page.getByRole('alertdialog')).toContainText('Вийти з гри?');
  await expect(word(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Вийти з гри' }).click();
  await page.getByRole('button', { name: 'Продовжити' }).click();
  await page.getByRole('button', { name: 'Меню гри' }).click();
  await page.getByRole('button', { name: 'Завершити зараз' }).click();
  await breathe(page);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Завершити' }).click();
  await expect(page.getByRole('heading', { name: 'Рахунок' })).toBeVisible();
  await expect(page.getByText('Перемога')).toHaveCount(0);
  await page.getByRole('button', { name: 'До меню' }).click();
  await expect(page.getByRole('button', { name: 'Нова гра' })).toBeVisible();
});

test('a thumb that is still tapping changes nothing in the list', async ({ page }) => {
  const long = Array.from({ length: 11 }, (_, i) => ({ w: `слово${'абвгґдеєжзи'[i]}`, m: 'ok' }));
  const last = { words: long, cur: 'кавун', left: 0, hidden: true, last: { w: 'кавун', to: null } };
  await open(page, { game: game({ phase: 'last', turn: last }) });
  await page.getByRole('button', { name: 'Продовжити' }).click();
  await page.clock.runFor(700);
  const taker = page.locator('.taker').first();
  const box = (await taker.boundingBox())!;
  await taker.dblclick();
  await expect(page.locator('.tl-review__total')).toHaveText('+12');
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.getByText('змінено')).toHaveCount(0);
  await expect(page.locator('.tl-review__total')).toHaveText('+12');
  // The sheet closes under the thumb as well.
  await page.clock.runFor(800);
  await page.locator('.slip').last().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Ніхто' }).dblclick();
  await expect(page.locator('.tl-review__total')).toHaveText('+11');
  await expect(page.getByText('змінено')).toHaveCount(1);
});

test('a pause just before the end does not cost the last word', async ({ page }) => {
  await open(page);
  await newGame(page);
  await begin(page);
  const w = (await word(page).textContent())!;
  await page.clock.runFor(58_000);
  await page.getByRole('button', { name: 'Пауза' }).click();
  await page.clock.runFor(700);
  await page.getByRole('button', { name: 'Продовжити' }).click();
  await untilTimeUp(page);
  await expect(word(page)).toHaveText(w);
});

test('the count stops when the page is hidden or cancelled by a double tap', async ({ page }) => {
  await open(page);
  await newGame(page);
  await page.clock.runFor(700);
  const start = page.getByRole('button', { name: 'Почати хід' });
  await start.click();
  await page.clock.runFor(800);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.runFor(5000);
  await expect(word(page)).toHaveCount(0);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await start.click();
  await page.clock.runFor(900);
  await page.locator('.tl-count').dblclick();
  await page.clock.runFor(5000);
  await expect(start).toBeVisible();
  expect((await stored(page)).phase).toBe('ready');
});

/** How many words the phone remembers as played; -1 when it keeps no memory at all. */
const remembered = (page: Page): Promise<number> =>
  page.evaluate((k) => {
    const raw = localStorage.getItem(k);
    return raw ? Object.values(JSON.parse(raw) as Record<string, { r: number[] }>).reduce((n, d) => n + d.r.length, 0) : -1;
  }, `${KEY}seen`);

test('the installed app remembers the words of a turn dropped by «Завершити зараз», but not the one left on the screen', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  await open(page);
  await newGame(page);
  await begin(page);
  await answer(page, 4);
  await page.getByRole('button', { name: 'Пауза' }).click();
  await page.getByRole('button', { name: 'Меню гри' }).click();
  await page.getByRole('button', { name: 'Завершити зараз' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('Цей хід не зарахується.');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Завершити' }).click();
  await page.clock.runFor(1000);
  expect(await remembered(page)).toBe(4);
});

test('a browser tab keeps no memory of words', async ({ page }) => {
  await open(page);
  await newGame(page);
  await begin(page);
  await answer(page, 3);
  await page.clock.runFor(1000);
  expect(await remembered(page)).toBe(-1);
});

const say = (p: Page, name: RegExp) => p.locator('.says').getByRole('button', { name });
const done = async (p: Page) => {
  await p.getByRole('dialog').getByRole('button', { name: 'Готово' }).click();
  await p.clock.runFor(500); // a person's pause: quicker would be a double tap (helpers.ts, `breathe`)
};

test('setup: every line opens its sheet, every choice stays for the next time', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await page.getByRole('button', { name: 'Більше: команди' }).click();
  await page.getByRole('button', { name: 'Більше: команди' }).click();
  // Four teams: the target comes closer by itself.
  await expect(say(page, /^Граємо до/)).toHaveText('Граємо до 20 балів');
  await say(page, /^Грають/).click();
  const names = page.locator('.squad__name');
  await expect(names).toHaveCount(4);
  const second = (await names.nth(1).textContent())!.trim();
  await names.first().click();
  // The old name is selected: typing replaces it.
  await page.getByLabel('Назва команди').pressSequentially(second);
  await page.keyboard.press('Enter');
  await expect(names.first()).toHaveText(`${second} 2`);
  // A name written by hand survives «Інші назви».
  await page.getByRole('button', { name: 'Інші назви' }).click();
  await expect(names.first()).toHaveText(`${second} 2`);
  await expect(names.nth(1)).not.toHaveText(second);
  await done(page);
  await say(page, /^Слова/).click();
  await page.getByRole('switch', { name: /^Звичайні/ }).click({ force: true });
  await expect(page.getByRole('switch', { name: /^Легкі/ })).toBeDisabled();
  await expect(page.getByText('Хоч якісь слова мають лишитися.')).toBeVisible();
  await done(page);
  await say(page, /^На хід/).click();
  await page.getByRole('radio', { name: '45 с' }).click({ force: true });
  await done(page);
  await say(page, /^Граємо до/).click();
  await page.getByRole('radio', { name: '50' }).click({ force: true });
  await done(page);
  await expect(say(page, /^Пропуск/)).toHaveText('Пропуск коштує бал');
  await say(page, /^Пропуск/).click();
  await page.getByRole('radio', { name: /^Нічого/ }).click({ force: true });
  await done(page);
  await expect(say(page, /^Останнє слово/)).toHaveText('Останнє слово вгадують усі');
  await say(page, /^Останнє слово/).click();
  await page.getByRole('radio', { name: /^Вгадує своя команда/ }).click({ force: true });
  await done(page);
  const all = [/^Гра звичайна$/, /^Грають .+ 2, .+ та ще 2$/, /^Хто з ким, вирішуєте самі$/, /^Слова легкі$/, /^На хід 45 секунд$/, /^Граємо до 50 балів$/, /^Пропуск нічого не коштує$/, /^Останнє слово вгадує своя команда$/];
  await expect(page.locator('.say')).toHaveText(all);
  await page.clock.runFor(1000);
  await page.reload();
  await page.locator('.game-tile--tlumach').click();
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await expect(page.locator('.say')).toHaveText(all);
});

const ROSTER = ['Оля', 'Тарас', 'Ліза', 'Іван', 'Юрко'].map((name, i) => ({ id: `p${i}`, name, on: true }));

test('the phone splits the players and says who explains, in turn', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await say(page, /^Хто з ким/).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByRole('button', { name: 'Поділити' })).toBeDisabled();
  for (const { name } of ROSTER) {
    await sheet.getByRole('textbox').first().fill(name);
    await page.keyboard.press('Enter');
  }
  await sheet.getByRole('button', { name: 'Поділити' }).click();
  const chips = page.locator('.squad .chip');
  await expect(chips).toHaveCount(5);
  // Somebody is moved to the other team, and back it goes when that leaves one alone.
  const small = page.locator('.squad').filter({ has: page.locator('.chip:nth-child(2):last-child') });
  await small.locator('.chip').first().click();
  await expect(page.getByText('У кожній команді має бути хоча б двоє.').first()).toBeVisible();
  await page.getByRole('button', { name: 'Перемішати' }).click();
  await done(page);
  await expect(say(page, /^Хто з ким/)).toHaveText('Хто з ким, вирішив телефон');
  // Two teams of five people is all there is.
  await expect(page.getByRole('button', { name: 'Більше: команди' })).toBeDisabled();
  await page.getByRole('button', { name: 'Поїхали' }).click();

  const person = page.locator('.tl-ready__person');
  const who = async () => (await person.locator('b').textContent())!;
  const passed = await who();
  await person.click();
  const first = await who();
  expect(first).not.toBe(passed);
  const g = await stored(page);
  expect(g.squads.flat().map((m: { name: string }) => m.name).sort()).toEqual(ROSTER.map((r) => r.name).sort());
  const team = g.squads[g.order[0]].map((m: { name: string }) => m.name);
  expect(team).toContain(first);

  // The turn is over: the next team, and in the circle after it the one who was passed over.
  const pass = async () => {
    await begin(page);
    await page.clock.runFor(61_000);
    await page.getByRole('button', { name: 'Ніхто' }).click();
    await page.clock.runFor(800);
    await page.getByRole('button', { name: /^Далі / }).click();
  };
  await pass();
  expect(team).not.toContain(await who());
  await page.clock.runFor(1000);
  await page.reload();
  await page.locator('.game-tile--tlumach').click();
  await expect(page.locator('.home__state')).toContainText(/Далі .+\.$/);
  await page.getByRole('button', { name: 'Продовжити' }).click();
  await pass();
  expect(await who()).toBe(passed);

  // The names are switched off in the middle of the game: it goes on without them.
  await page.getByRole('button', { name: 'Меню гри' }).click();
  await page.getByRole('button', { name: 'Хто грає' }).click();
  await page.getByRole('switch', { name: /^Грати з іменами/ }).click({ force: true });
  await expect(person).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Почати хід' })).toBeVisible();
});

test('words that do not load are reported, and the second try works', async ({ page }) => {
  let block = true;
  await page.route(/\/words-[\w-]+\.js$/, (r) => (block ? r.abort() : r.continue()));
  await open(page);
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await expect(page.getByText('Слова не завантажилися.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Поїхали' })).toHaveCount(0);
  await page.waitForTimeout(500); // this screen tries by itself too: let that fail before the way is free
  block = false;
  await page.getByRole('button', { name: 'Спробувати ще' }).click();
  // Some browsers keep refusing a module that failed once: then the second tap reloads the page.
  const retry = page.getByRole('button', { name: 'Спробувати ще' });
  await expect(retry.or(page.getByRole('button', { name: 'Поїхали' }))).toBeVisible();
  if (await retry.isVisible()) {
    await retry.click();
    await page.locator('.game-tile--tlumach').click();
    await page.getByRole('button', { name: 'Нова гра' }).click();
  }
  await expect(page.getByRole('button', { name: 'Поїхали' })).toBeEnabled();
});

/* ─────────────────────────── «Капелюх»: the same words three times (§14) ─────────────────────────── */

test('the hat is chosen in the setup and filled with new words; what is skipped is not shown to the table', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await page.getByRole('button', { name: 'Гра звичайна' }).click();
  await page.getByRole('radio', { name: /^Капелюх/ }).click();
  await page.locator('.sheet').getByRole('button', { name: 'Готово' }).click();
  await page.clock.runFor(500);
  await expect(page.getByRole('button', { name: 'Гра в капелюх' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Граємо до/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'У капелюсі 30 слів' }).click();
  await page.locator('.sheet').getByRole('radio', { name: '20' }).click();
  await page.locator('.sheet').getByRole('button', { name: 'Готово' }).click();
  await page.clock.runFor(500);
  await page.getByRole('button', { name: 'Поїхали' }).click();
  await expect(page.locator('.tl-ready__state')).toContainText('1 із 3. У капелюсі 20 слів');
  await expect(page.getByText('Пояснюйте словами. Саме слово, спільнокореневі й переклад казати не можна.')).toBeVisible();

  await begin(page);
  const said = await answer(page, 2);
  const [skipped] = await answer(page, 1, skip);
  const late = (await word(page).textContent())!;
  await page.clock.runFor(61_000);
  // No last word for everybody: it will be played again.
  await expect(page.getByText('Вгадують усі')).toHaveCount(0);
  await expect(page.locator('.tl-review__total')).toHaveText('+1');
  await expect(page.locator('.slip__word')).toHaveText([...said, 'у капелюх', 'у капелюх']);
  const seen = await page.locator('body').innerText();
  expect(seen).not.toContain(skipped!);
  expect(seen).not.toContain(late);
  // Called before the signal: a tap opens the word and counts it.
  await page.clock.runFor(800);
  await page.locator('.slip').last().click();
  await expect(page.locator('.slip__word').last()).toHaveText(late);
  await expect(page.locator('.tl-review__total')).toHaveText('+2');
  await page.getByRole('button', { name: /^Далі/ }).click();
  await expect(page.locator('.tl-ready__state')).toContainText('1 із 3. У капелюсі 17 слів');
  await expect(page.locator('.race__goal')).toHaveCount(0);
});

test('the hat goes round three times: words, gestures, one word, and the best score wins', async ({ page }) => {
  const words = ['кавун', 'міст', 'сусід'];
  await open(page, { game: game({ hat: { words, left: words, stage: 0 } }) });
  await page.getByRole('button', { name: 'Продовжити' }).click();
  const guessAll = async (n: number) => {
    for (let i = 0; i < n; i++) {
      await ok(page).click();
      await page.clock.runFor(300);
    }
  };
  const next = async (team: string) => {
    await page.clock.runFor(800);
    await page.getByRole('button', { name: `Далі ${team}` }).click();
  };
  await begin(page);
  const first = (await word(page).textContent())!;
  await skip(page).click();
  await page.clock.runFor(300);
  await guessAll(2);
  // Only the skipped word is left: it has come back and cannot be skipped again.
  await expect(word(page)).toHaveText(first);
  await expect(skip(page)).toBeDisabled();
  await guessAll(1);
  await expect(page.getByText('Капелюх порожній! Далі ті самі слова, але жестами.')).toBeVisible();
  await expect(page.locator('.tl-review__total')).toHaveText('+3');
  await next('Комети');
  await expect(page.locator('.tl-ready__state')).toContainText('2 із 3. У капелюсі 3 слова');
  await expect(page.getByText('Ті самі слова, тепер самими жестами. Ані звуку!')).toBeVisible();
  await begin(page);
  await guessAll(1);
  await page.clock.runFor(61_000);
  await next('Їжаки');
  await expect(page.getByText('Самі жести, ані звуку.')).toBeVisible();
  // A reload in the middle of a turn: the word is covered, the hat is the same.
  await begin(page);
  await page.reload();
  await page.locator('.game-tile--tlumach').click();
  await page.getByRole('button', { name: 'Продовжити' }).click();
  await page.clock.runFor(700);
  await page.getByRole('button', { name: 'Продовжити' }).click();
  await page.clock.runFor(500);
  await guessAll(2);
  await next('Комети');
  await expect(page.locator('.tl-ready__state')).toContainText('3 із 3. У капелюсі 3 слова');
  await begin(page);
  await guessAll(3);
  await expect(page.getByText('Капелюх порожній!')).toBeVisible();
  await page.clock.runFor(800);
  await page.getByRole('button', { name: 'Хто переміг?' }).click();
  await expect(page.getByText('Перемога!')).toBeVisible();
  await expect(page.locator('.tl-end__name')).toHaveText('Їжаки');
  await page.clock.runFor(800);
  await page.getByRole('button', { name: 'Ще гра' }).click();
  await expect(page.locator('.tl-ready__state')).toContainText('1 із 3. У капелюсі 3 слова');
  expect((await stored(page)).hat.words).not.toEqual(words);
});
