/** «17%» on one phone (docs/concepts/21-balderdash.md §2) and in a room (§3). */
import { expect, test, type Page } from '@playwright/test';
import { breathe } from './helpers';
import { startRelay, type FakeRelay } from './relay';
import { hangUp, openTable, SLOW } from './rooms';
import { covered, openGame, press, stored, text, uncover, writeAndPass } from './turns';

test.use({ serviceWorkers: 'block' });

type Stored = { phase: string; at: number; pack: { text: string; means: string }[]; lines: { text: string; by: number[]; of: string }[]; votes: number[]; points: number[] };
const game = (p: Page) => stored<Stored>(p, 'balderdash:game');
const lines = (p: Page) => p.locator('button.bl-line');

test('a word from the first look to the points', async ({ page }) => {
  test.setTimeout(90_000);
  await openGame(page, 'balderdash', 3);
  await press(page, 'Почати');
  await expect(page.locator('.ba-word')).toContainText((await game(page))!.pack[0]!.text);
  await press(page, 'Інше слово');
  const { text: word, means } = (await game(page))!.pack[1]!;
  await expect(page.locator('.ba-word')).toContainText(word);
  await press(page, 'Вигадуємо');
  for (const [i, made] of ['старий гриб.', 'Дядько по матері', 'Міра молока'].entries()) {
    await covered(page);
    await expect(page.locator('.bl-mark.is-in')).toHaveCount(i);
    const seen = await text(page);
    for (const secret of [means, 'гриб', 'Дядько']) expect(seen).not.toContain(secret);
    await uncover(page);
    await expect(page.locator('.pass')).not.toHaveClass(/is-armed/); // nothing is written yet
    await writeAndPass(page, made);
  }
  // All of it lies on the table: three made up, the truth and one of another word.
  await expect(page.getByText('Читаємо вголос')).toBeVisible();
  await expect(page.locator('.bl-line')).toHaveCount(5);
  for (const line of ['Старий гриб', 'Дядько по матері', means]) await expect(page.locator('.bl-line__text', { hasText: line }).first()).toBeVisible();
  await press(page, 'Голосуємо');
  await expect(page.getByRole('heading', { name: 'За що Гравець 1?' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Відкриваємо' })).toBeDisabled();
  // The second tap of one finger is not the next player's answer.
  await lines(page).filter({ hasText: 'Старий гриб' }).dblclick();
  await expect(page.getByRole('heading', { name: 'За що Гравець 2?' })).toBeVisible();
  await page.waitForTimeout(400);
  await lines(page).filter({ hasText: 'Міра молока' }).click();
  await page.getByRole('button', { name: 'Назад' }).click();
  await expect(page.getByRole('heading', { name: 'За що Гравець 2?' })).toBeVisible();
  await page.waitForTimeout(400);
  await lines(page).filter({ hasText: 'Старий гриб' }).click();
  await page.waitForTimeout(400);
  await lines(page).filter({ hasText: means }).click();
  await expect(page.getByRole('heading', { name: 'Усі відповіли' })).toBeVisible();
  await page.reload();
  await page.locator('.game-tile--balderdash').click();
  await page.getByRole('button', { name: 'Продовжити' }).click();
  await press(page, 'Відкриваємо');

  // The first player voted for the own one: that counts for nothing.
  await expect(page.getByText('За це: Гравець 2')).toBeVisible();
  await expect(page.locator('.bl-by')).toHaveText('');
  await press(page, 'Хто це вигадав?');
  await expect(page.locator('.bl-by')).toHaveText('Гравець 1');
  await press(page, 'Далі');
  await expect(page.getByRole('heading', { name: 'Насправді' })).toBeVisible();
  await expect(page.locator('.bl-says')).toHaveText(means);
  await expect(page.getByText('За це: Гравець 3')).toBeVisible();
  await press(page, 'Далі');
  await expect(page.getByRole('heading', { name: 'Нікого не переконали' })).toBeVisible();
  await expect(page.locator('.bl-rest li')).toHaveCount(3);
  await press(page, 'До балів');
  await expect(page.locator('.bl-table li').first()).toHaveAttribute('aria-label', /Гравець 3.*2 бали/);
  await press(page, 'Наступне слово');
  await expect(page.locator('.course__said')).toHaveText(/Слово 2\sіз\s3/);

  // The end in the middle, and the same table once more.
  await page.getByRole('button', { name: 'Меню гри' }).click();
  await page.getByRole('button', { name: 'Закінчити гру' }).click();
  await expect(page.getByRole('heading', { name: 'Перемагає Гравець 3' })).toBeVisible();
  await press(page, 'Ще раз');
  await expect(page.locator('.course__said')).toHaveText(/Слово 1\sіз\s3/);
});

test('what is written waits under the cover; a turn is passed over; another word asks first', async ({ page }) => {
  await openGame(page, 'balderdash', 4);
  await press(page, 'Почати');
  await press(page, 'Вигадуємо');
  await uncover(page);
  await page.locator('.write__field').fill('Маленький гвинтик у годиннику');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await covered(page);
  expect(await text(page)).not.toContain('гвинтик');
  await page.waitForTimeout(700);
  await page.reload();
  await page.locator('.game-tile--balderdash').click();
  await page.getByRole('button', { name: 'Продовжити' }).click();
  await uncover(page);
  await expect(page.locator('.write__field')).toHaveValue('Маленький гвинтик у годиннику');
  await writeAndPass(page, 'Маленький гвинтик');
  await page.getByRole('button', { name: 'Меню гри' }).click();
  await page.getByRole('button', { name: 'Пропустити чергу' }).click();
  await expect(page.locator('.bl-mark.is-in')).toHaveCount(2);
  await page.getByRole('button', { name: 'Меню гри' }).click();
  await page.getByRole('button', { name: 'Інше слово' }).click();
  await page.waitForTimeout(500);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Інше слово' }).click();
  await expect(page.locator('.ba-word')).toContainText((await game(page))!.pack[1]!.text);
  await press(page, 'Вигадуємо');
  await expect(page.locator('.bl-mark.is-in')).toHaveCount(0);
});

test.describe('a room', () => {
  let relay: FakeRelay;
  test.beforeAll(async () => {
    relay = await startRelay();
  });
  test.afterEach(hangUp);
  test.afterAll(() => relay.close());

  test('everybody writes and votes at once, the admin opens', async ({ browser }, info) => {
    test.setTimeout(240_000);
    const { phones } = await openTable(browser, (info.project as unknown as { use: Record<string, unknown> }).use, relay, 'balderdash', ['Олена', 'Тарас', 'Іван', 'Софія']);
    const [a, b, c, d] = phones as [Page, Page, Page, Page];
    await press(a, 'Почати');
    await expect(b.getByText('Вигадай, що це означає.')).toBeVisible(SLOW);
    const first = await b.locator('.role-card--cover').innerText();
    // Somebody knows it: everybody gets another one.
    await uncover(b);
    await b.getByRole('button', { name: 'Знаю це слово' }).click();
    await expect.poll(async () => (await d.locator('.role-card--cover').innerText()) !== first, SLOW).toBe(true);
    for (const [p, made] of [[a, 'Старий гриб'], [b, 'Дядько по матері'], [c, 'Міра молока']] as const) {
      await uncover(p);
      await writeAndPass(p, made);
    }
    await expect(a.getByRole('heading', { name: /Готово 3\sіз\s4/ })).toBeVisible(SLOW);
    await expect(a.getByText('Чекаємо: Софія')).toBeVisible();
    await d.locator('.reveal-pad').click();
    await d.locator('.write__field').fill('Козацький танець');
    await d.waitForTimeout(600);
    await d.reload();
    await d.getByRole('button', { name: 'Повернутися' }).click();
    await expect(d.locator('.reveal-pad')).toContainText('Продовжити', SLOW);
    await uncover(d);
    await expect(d.locator('.write__field')).toHaveValue('Козацький танець');
    await writeAndPass(d, 'Козацький танець');

    for (const p of phones) await expect(lines(p)).toHaveCount(5, SLOW);
    // One's own cannot be chosen, and it says so to nobody else.
    await expect(lines(b).filter({ hasText: 'Дядько по матері' })).toBeDisabled();
    await expect(a.getByText('твоє')).toHaveCount(1);
    for (const [p, line] of [[b, 'Старий гриб'], [c, 'Старий гриб'], [a, 'Козацький танець']] as const) {
      await lines(p).filter({ hasText: line }).click();
      await p.getByRole('button', { name: /^Голосую за/ }).click();
      await expect(p.getByText(/^Твій вибір/)).toBeVisible({ timeout: 1500 });
    }
    await expect(a.getByRole('button', { name: 'Не чекати решти' })).toBeVisible(SLOW);
    await press(a, 'Не чекати решти');
    for (const p of phones) await expect(p.getByText('За це: Олена')).toBeVisible(SLOW);
    await expect(b.getByText('Далі веде адмін.')).toBeVisible();
    await press(a, 'Хто це вигадав?', SLOW);
    await expect(c.locator('.bl-by')).toHaveText('Софія', SLOW);
    await press(a, 'Далі', SLOW);
    await expect(d.getByText('За це: Тарас, Іван')).toBeVisible(SLOW);
    await press(a, 'Хто це вигадав?', SLOW);
    await press(a, 'Далі', SLOW);
    await expect(c.getByText('За це ніхто')).toBeVisible(SLOW);
    await press(a, 'Далі', SLOW);
    await press(a, 'До балів', SLOW);
    for (const p of phones) await expect(p.locator('.bl-table li').first()).toHaveAttribute('aria-label', /Олена.*2 бали/, SLOW);
    await press(a, 'Наступне слово', SLOW);
    await expect(c.getByText('Вигадай, що це означає.')).toBeVisible(SLOW);

    // The admin ends it, and the same table plays again.
    await a.getByRole('button', { name: 'Меню гри' }).click();
    await a.getByRole('button', { name: 'Закінчити гру' }).click();
    await breathe(a);
    await a.getByRole('alertdialog').getByRole('button', { name: 'Закінчити гру' }).click();
    for (const p of phones) await expect(p.getByRole('heading', { name: 'Перемагає Олена' })).toBeVisible(SLOW);
    await press(a, 'Ще раз', SLOW);
    await expect(b.getByText('Вигадай, що це означає.')).toBeVisible(SLOW);
  });
});
