/** «Just One» on one phone (docs/concepts/19-just-one.md §2) and in a room (§3). */
import { expect, test, type Page } from '@playwright/test';
import { breathe } from './helpers';
import { startRelay, type FakeRelay } from './relay';
import { hangUp, openTable, SLOW } from './rooms';
import { covered, openGame, press, stored, text, uncover, writeAndPass } from './turns';

test.use({ serviceWorkers: 'block' });

type Stored = { phase: string; players: string[]; pack: { text: string }[]; at: number; past: { fate: string }[] };
const game = (p: Page) => stored<Stored>(p, 'justone:game');

test('a word from the first hint to the verdict, and a slip of the finger taken back', async ({ page }) => {
  test.setTimeout(60_000);
  await openGame(page, 'justone', 4);
  await press(page, 'Почати');
  await covered(page);
  const g = (await game(page))!;
  const word = g.pack[0]!.text;
  expect(await text(page)).not.toContain(word);
  await uncover(page);
  await expect(page.locator('.jo-word')).toContainText(word);
  await expect(page.locator('.pass')).not.toHaveClass(/is-armed/); // an empty hint is not passed on
  // Another word, while nothing is written.
  await page.getByRole('button', { name: 'Інше слово' }).click();
  await covered(page);
  await uncover(page);
  const other = (await game(page))!.pack[1]!.text;
  await expect(page.locator('.jo-word')).toContainText(other);
  await writeAndPass(page, 'синій');
  await covered(page);
  expect(await text(page)).not.toContain('синій');
  await uncover(page);
  await writeAndPass(page, 'Синя');
  await uncover(page);
  await writeAndPass(page, 'високо');

  // Everybody but the one who guesses: the two that are alike are out, and may come back.
  await covered(page);
  await expect(page.getByText('Усі разом')).toBeVisible();
  await uncover(page);
  await expect(page.locator('.jo-hint.is-out')).toHaveCount(2);
  await page.getByRole('button', { name: 'синій: вибула' }).click();
  await expect(page.locator('.jo-hint.is-out')).toHaveCount(1);
  await expect(page.locator('.pass')).toHaveClass(/is-armed/);
  await page.locator('.pass').click();
  await expect(page.locator('.jo-hint')).toHaveCount(2);
  const seen = await text(page);
  expect(seen).toContain('Вибула 1 підказка');
  expect(seen).not.toContain(other);
  expect(seen).not.toContain('Синя');

  await press(page, 'Показати слово');
  await expect(page.locator('.jo-word')).toContainText(other);
  await press(page, 'Не вгадано');
  await covered(page);
  await expect(page.getByText(/Слово 3\sіз\s13/)).toBeVisible(); // the next one went with it
  await page.getByRole('button', { name: 'Меню гри' }).click();
  await page.getByRole('button', { name: 'Виправити попереднє слово' }).click();
  await expect(page.locator('.jo-word')).toContainText(other);
  await press(page, 'Вгадано');
  await covered(page);
  await expect(page.getByText(/Слово 2\sіз\s13/)).toBeVisible();
  expect((await game(page))!.past.map((p) => p.fate)).toEqual(['won']);
});

test('what is written waits under the cover: another app, a reload', async ({ page }) => {
  await openGame(page, 'justone', 5);
  await press(page, 'Почати');
  await uncover(page);
  await page.locator('.write__field').fill('ліхтар на скелі');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await covered(page);
  expect(await text(page)).not.toContain((await game(page))!.pack[0]!.text);
  await page.waitForTimeout(700);
  await page.reload();
  await page.locator('.game-tile--justone').click();
  await page.getByRole('button', { name: 'Продовжити' }).click();
  await covered(page);
  await expect(page.locator('.reveal-pad')).toContainText('Продовжити');
  await uncover(page);
  await expect(page.locator('.write__field')).toHaveValue('ліхтар на скелі');
});

test('a short game of three: two hints each, a pass, the end, once more', async ({ page }) => {
  test.setTimeout(60_000);
  await openGame(page, 'justone', 3);
  await page.getByRole('button', { name: /^Вгадуємо/ }).click();
  await page.getByRole('radio', { name: '7' }).click();
  await page.getByRole('button', { name: 'Готово' }).click();
  await breathe(page);
  await press(page, 'Почати');
  for (let k = 0; k < 2; k++) {
    for (let w = 0; w < 2; w++) {
      await covered(page);
      await uncover(page);
      await writeAndPass(page, `щось${'абвг'[w]}`, `інше${'абвг'[w]}`);
    }
    await uncover(page);
    await expect(page.locator('.pass')).toHaveClass(/is-armed/);
    await page.locator('.pass').click();
    if (k === 1) {
      await press(page, 'Пасую');
      await press(page, 'Далі');
    } else {
      await press(page, 'Показати слово');
      await press(page, 'Вгадано');
    }
  }
  await covered(page);
  await page.getByRole('button', { name: 'Меню гри' }).click();
  await page.getByRole('button', { name: 'Закінчити гру' }).click();
  await expect(page.getByRole('heading', { name: /Вгадано 1\sіз\s7/ })).toBeVisible();
  await expect(page.locator('.jo-said')).toHaveCount(2);
  await press(page, 'Ще раз');
  await covered(page);
  await expect(page.getByText(/Слово 1\sіз\s7/)).toBeVisible();
});

test.describe('a room', () => {
  let relay: FakeRelay;
  test.beforeAll(async () => {
    relay = await startRelay();
  });
  test.afterEach(hangUp);
  test.afterAll(() => relay.close());

  test('everybody writes at once, the one who guesses sees only what is left', async ({ browser }, info) => {
    test.setTimeout(240_000);
    const { phones } = await openTable(browser, (info.project as unknown as { use: Record<string, unknown> }).use, relay, 'justone', ['Олена', 'Тарас', 'Іван', 'Софія']);
    const [a, b, c, d] = phones as [Page, Page, Page, Page];
    await press(a, 'Почати');
    // The first word is Olena's to guess.
    await expect(a.getByRole('heading', { name: 'Вгадувати тобі' })).toBeVisible(SLOW);
    let word = '';
    for (const p of [b, c, d]) {
      await expect(p.getByText('Пиши підказку')).toBeVisible(SLOW);
      await uncover(p);
      const mine = (await p.locator('.jo-word').innerText()).trim();
      expect(word || mine).toBe(mine);
      word = mine;
    }
    await b.locator('.write__field').fill('зірка');
    await writeAndPass(c, 'Зірки');
    // The own page does not wait for the room.
    await expect(c.getByRole('heading', { name: /Готово \d\sіз\s3/ })).toBeVisible({ timeout: 1500 });
    await expect(a.getByText('Чекаємо: Тарас, Софія')).toBeVisible(SLOW);
    await b.waitForTimeout(600);
    await b.reload();
    await b.getByRole('button', { name: 'Повернутися' }).click();
    await expect(b.locator('.reveal-pad')).toContainText('Продовжити', SLOW);
    await uncover(b);
    await expect(b.locator('.write__field')).toHaveValue('зірка');
    await writeAndPass(b, 'зірка');
    await writeAndPass(d, 'дорога');

    for (const p of [b, c, d]) await expect(p.locator('.jo-hint.is-out')).toHaveCount(2, SLOW);
    await expect(a.getByText('Прибирають однакові підказки.')).toBeVisible(SLOW);
    expect(await text(a)).not.toContain(word);
    expect(await text(a)).not.toContain('дорога');
    // Any of the writers may put one back, and all of them see it.
    await d.getByRole('button', { name: 'зірка: вибула' }).click();
    await expect(d.locator('.jo-hint.is-out')).toHaveCount(1, { timeout: 1500 });
    await expect(b.locator('.jo-hint.is-out')).toHaveCount(1, SLOW);
    await press(b, /^Готово, вгадує Олена/, SLOW);
    await expect(a.locator('.jo-hint')).toHaveCount(2, SLOW);
    expect(await text(a)).not.toContain(word);
    await expect(a.getByRole('button', { name: 'Вгадано' })).toHaveCount(0);
    await press(d, 'Вгадано', SLOW);
    for (const p of phones) await expect(p.locator('.jo-word')).toContainText(word, SLOW);
    await expect(b.getByText('Далі веде адмін.')).toBeVisible();
    await press(a, 'Далі', SLOW);
    await expect(b.getByRole('heading', { name: 'Вгадувати тобі' })).toBeVisible(SLOW);
    await expect(a.getByText('Пиши підказку')).toBeVisible(SLOW);

    // The admin ends it, and the same table plays again.
    await a.getByRole('button', { name: 'Меню гри' }).click();
    await a.getByRole('button', { name: 'Закінчити гру' }).click();
    await breathe(a);
    await a.getByRole('alertdialog').getByRole('button', { name: 'Закінчити гру' }).click();
    for (const p of phones) await expect(p.getByRole('heading', { name: /Вгадано 1\sіз\s13/ })).toBeVisible(SLOW);
    await press(a, 'Ще раз', SLOW);
    await expect(b.getByRole('heading', { name: 'Вгадувати тобі' })).toBeVisible(SLOW);
  });
});
