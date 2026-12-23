/**
 * «Тлумач» on one phone (docs/concepts/11-tlumach.md §10). The page's clock is Playwright's, so a
 * 60-second turn takes no time: `runFor` ticks every timer, `fastForward` jumps like a frozen page.
 */
import { expect, test, type Page } from '@playwright/test';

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
  await page.getByRole('button', { name: 'Далі' }).click();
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
  cfg: { sec: 60, target: 20, penalty: true, lastForAll: true, levels: ['easy', 'normal'] },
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
  const other = page.locator('.tl-taker:not(.is-own):not(.tl-taker--none)');
  const rival = (await other.textContent())!.trim();
  await other.click();
  await expect(page.locator('.tl-review__total')).toHaveText('+2');
  await expect(page.locator('.tl-list__word')).toHaveText([...said, last]);
  await page.clock.runFor(800);
  await page.getByRole('button', { name: `Далі: ${rival}` }).click();
  await expect(page.locator('.tl-ready__name')).toHaveText(rival);
  const row = (name: string) => page.locator('.tl-scores__row', { hasText: name }).locator('.tl-scores__n');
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
  const left = await page.getByText(/^Ще \d+ с$/).textContent();
  await page.clock.runFor(120_000);
  await expect(page.getByText(left!)).toBeVisible();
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
  const left = Number((await page.getByText(/^Ще \d+ с$/).textContent())!.match(/\d+/)![0]);
  expect(left).toBeGreaterThanOrEqual(52);
  expect(left).toBeLessThanOrEqual(56);
});

test('with the last word off, a late tap neither scores nor skips the list', async ({ page }) => {
  await open(page, { game: game({ cfg: { sec: 45, target: 20, penalty: true, lastForAll: false, levels: ['hard'] } }) });
  await page.getByRole('button', { name: 'Продовжити' }).click();
  await begin(page);
  await answer(page, 2);
  const box = (await ok(page).boundingBox())!;
  await page.clock.runFor(43_000);
  while (!(await page.locator('.tl-review').isVisible())) await page.clock.runFor(100);
  // «Далі» is now where «Вгадали» was.
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator('.tl-list__row').last()).toContainText('не встигли');
  await expect(page.locator('.tl-review__total')).toHaveText('+2');
  // It was called in time after all.
  await page.clock.runFor(800);
  await page.locator('.tl-list__row').last().click();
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

const words = (...m: string[]) => m.map((x, i) => ({ w: `слово${'абвгґдеє'[i]}`, m: x }));
const review = (over: Record<string, unknown> = {}, last: unknown = { w: 'кавун', to: 1 }) =>
  game({ phase: 'review', turn: { words: words('ok', 'ok', 'skip'), cur: '', left: 0, hidden: false, last }, ...over });

test('the list corrects itself: +1, −1, 0, the last word, and once more after «Далі»', async ({ page }) => {
  await open(page, { game: review() });
  await page.getByRole('button', { name: 'Продовжити' }).click();
  const total = page.locator('.tl-review__total');
  const row = page.locator('.tl-list__row').first();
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
  await page.locator('.tl-list__row').last().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Їжаки' }).click();
  await expect(total).toHaveText('+2');
  await page.clock.runFor(800);
  await page.getByRole('button', { name: 'Далі: Комети' }).click();
  await page.getByRole('button', { name: 'Меню гри' }).click();
  await page.getByRole('button', { name: 'Назад до списку слів' }).click();
  await expect(total).toHaveText('+2');
});

test('the circle is finished, a tie plays on, the winner is named, the rematch starts with the next team', async ({ page }) => {
  await open(page, { game: review({ scores: [19, 21], pos: 1, order: [1, 0], starter: 1 }, { w: 'кавун', to: 0 }) });
  await page.getByRole('button', { name: 'Продовжити' }).click();
  await page.clock.runFor(800);
  // 19 + 1 + 1 = 21: a tie.
  await page.getByRole('button', { name: 'Далі: Комети' }).click();
  await expect(page.getByText('Додаткове коло')).toBeVisible();
  await begin(page);
  await answer(page, 2);
  await page.clock.runFor(60_000);
  await page.clock.runFor(700);
  await page.getByRole('button', { name: 'Ніхто' }).click();
  await page.clock.runFor(800);
  await page.getByRole('button', { name: 'Далі: Їжаки' }).click();
  await begin(page);
  await page.clock.runFor(61_000);
  await page.getByRole('button', { name: 'Ніхто' }).click();
  await page.clock.runFor(800);
  // A double tap on «Підсумок» must not land on «Ще раз».
  await page.getByRole('button', { name: 'Підсумок' }).dblclick();
  await expect(page.getByText('Перемога')).toBeVisible();
  await expect(page.locator('.tl-ready__name')).toHaveText('Комети');
  await expect(page.locator('.tl-scores__row').first()).toContainText('23');
  await page.clock.runFor(800);
  await page.getByRole('button', { name: 'Ще раз' }).click();
  await expect(page.locator('.tl-ready__name')).toHaveText('Їжаки');
  await expect(page.locator('.tl-scores__n')).toHaveText(['0', '0']);
});

test('ending by hand shows the score without a winner; leaving asks and keeps the game', async ({ page }) => {
  await open(page);
  await newGame(page);
  await begin(page);
  await page.goBack();
  await expect(page.getByRole('alertdialog')).toContainText('Вийти з гри?');
  await expect(word(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'До меню' }).click();
  await page.getByRole('button', { name: 'Продовжити' }).click();
  await page.getByRole('button', { name: 'Меню гри' }).click();
  await page.getByRole('button', { name: 'Завершити зараз' }).click();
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
  const taker = page.locator('.tl-taker').first();
  const box = (await taker.boundingBox())!;
  await taker.dblclick();
  await expect(page.locator('.tl-review__total')).toHaveText('+12');
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.getByText('змінено')).toHaveCount(0);
  await expect(page.locator('.tl-review__total')).toHaveText('+12');
  // The sheet closes under the thumb as well.
  await page.clock.runFor(800);
  await page.locator('.tl-list__row').last().click();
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

test('a turn dropped by «Завершити зараз» still remembers its words', async ({ page }) => {
  await open(page);
  await newGame(page);
  await begin(page);
  const said = await answer(page, 4);
  await page.getByRole('button', { name: 'Пауза' }).click();
  await page.getByRole('button', { name: 'Меню гри' }).click();
  await page.getByRole('button', { name: 'Завершити зараз' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('Цей хід не зарахується.');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Завершити' }).click();
  await page.clock.runFor(1000);
  const seen = await page.evaluate((k) => Object.values(JSON.parse(localStorage.getItem(k)!)).flat(), `${KEY}seen`);
  expect(seen).toEqual(expect.arrayContaining(said));
});

test('setup: teams, names and levels; the last level stays on', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await page.getByRole('button', { name: 'Більше: команди' }).click();
  await page.getByRole('button', { name: 'Більше: команди' }).click();
  await expect(page.locator('.tl-names__one')).toHaveCount(4);
  await expect(page.getByRole('button', { name: /^Час і бали/ })).toContainText('до 20');
  const second = (await page.locator('.tl-names__one').nth(1).textContent())!.trim();
  await page.locator('.tl-names__one').first().click();
  // The old name is selected: typing replaces it.
  await page.getByLabel('Назва команди').last().pressSequentially(second);
  await page.getByRole('button', { name: 'Готово' }).click();
  await expect(page.locator('.tl-names__one').first()).toHaveText(`${second} 2`);
  await page.getByRole('switch', { name: /^Звичайні/ }).click({ force: true });
  await expect(page.getByRole('switch', { name: /^Легкі/ })).toBeDisabled();
  await page.reload();
  await page.locator('.game-tile--tlumach').click();
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await expect(page.locator('.tl-names__one').first()).toHaveText(`${second} 2`);
  await expect(page.getByRole('switch', { name: /^Легкі/ })).toBeDisabled();
});

test('words that do not load are reported, and the second try works', async ({ page }) => {
  let block = true;
  await page.route(/\/(easy|normal|hard)-[\w-]+\.js$/, (r) => (block ? r.abort() : r.continue()));
  await open(page);
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await expect(page.getByText('Слова не завантажилися.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Далі' })).toHaveCount(0);
  block = false;
  await page.getByRole('button', { name: 'Спробувати ще' }).click();
  // Some browsers keep refusing a module that failed once: then the second tap reloads the page.
  const retry = page.getByRole('button', { name: 'Спробувати ще' });
  await expect(retry.or(page.getByRole('button', { name: 'Далі' }))).toBeVisible();
  if (await retry.isVisible()) {
    await retry.click();
    await page.locator('.game-tile--tlumach').click();
    await page.getByRole('button', { name: 'Нова гра' }).click();
  }
  await expect(page.getByRole('button', { name: 'Далі' })).toBeEnabled();
});
