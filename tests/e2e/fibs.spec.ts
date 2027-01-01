/** «Брехалище» on one phone (docs/concepts/22-fibs.md §2) and in a room (§6). */
import { expect, test, type Page } from '@playwright/test';
import { breathe } from './helpers';
import { startRelay, type FakeRelay } from './relay';
import { hangUp, openTable, SLOW } from './rooms';
import { covered, openGame, press, stored, text, uncover, writeAndPass } from './turns';

test.use({ serviceWorkers: 'block' });

type Fact = { cat: string; at: number; text: string; answer: string; lies: string[] };
type Stored = { phase: string; fact: Fact | null; cats: string[]; lines: { text: string; by: number[]; of: string }[] };
const game = async (p: Page) => (await stored<Stored>(p, 'fibs:game'))!;
const lines = (p: Page) => p.locator('button.bl-line');
/** What the page shows of a fact before its gap. */
const start = (f: Fact) => f.text.split('___')[0]!.trim();
const choose = async (p: Page, n = 0) => {
  await expect(p.locator('.fi-cat')).toHaveCount(6);
  await p.waitForTimeout(950);
  await p.locator('.fi-cat').nth(n).click();
};
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

test('a fact from its category to the points', async ({ page }) => {
  test.setTimeout(90_000);
  await openGame(page, 'fibs', 3);
  await expect(page.getByRole('button', { name: 'Граємо 3 факти' })).toBeVisible();
  await press(page, 'Почати');
  await expect(page.getByRole('heading', { name: 'Обирає Гравець 1' })).toBeVisible();
  const six = await page.locator('.fi-cat').allInnerTexts();
  await press(page, 'Інші категорії');
  const others = await page.locator('.fi-cat').allInnerTexts();
  expect(others.filter((x) => six.includes(x))).toEqual([]);
  await choose(page, 2);
  await expect(page.locator('.fi-fact')).toBeVisible();
  const first = (await game(page)).fact!;
  await expect(page.locator('.fi-fact')).toContainText(start(first));
  expect(await text(page)).not.toContain(first.answer);
  // Somebody knows it: another one of the same category.
  await press(page, 'Інший факт');
  await expect.poll(async () => (await game(page)).fact!.at !== first.at).toBe(true);
  const { fact } = await game(page);
  expect(fact!.cat).toBe(first.cat);
  await expect(page.locator('.fi-fact')).toContainText(start(fact!));
  await press(page, 'Брешемо');

  await covered(page);
  await uncover(page);
  // The truth itself is no lie, however it is spelt.
  await page.locator('.write__field').fill(` ${fact!.answer.toUpperCase()}! `);
  await expect(page.locator('.pass')).toHaveClass(/is-armed/);
  await page.locator('.pass').click();
  await expect(page.getByRole('alert')).toHaveText('Це майже правда. Вигадай інше.');
  await expect(page.locator('.write__field')).toBeVisible();
  await page.locator('.write__field').fill('кавун у капелюсі');
  await expect(page.getByRole('alert')).toHaveText('');
  await page.waitForTimeout(900); // two taps in a row are one finger that trembles
  await page.locator('.pass').click();
  for (const [i, made] of ['Старе піаніно.', 'мокрий рушник'].entries()) {
    await covered(page);
    await expect(page.locator('.bl-mark.is-in')).toHaveCount(i + 1);
    expect(await text(page)).not.toContain('кавун');
    await uncover(page);
    await writeAndPass(page, made);
  }
  // All of it lies on the table: three made up, the truth and one the app has slipped in, all written alike.
  await expect(page.getByText('Читаємо вголос')).toBeVisible();
  await expect(page.locator('.bl-line')).toHaveCount(5);
  for (const line of ['Кавун у капелюсі', 'Старе піаніно', 'Мокрий рушник']) await expect(page.locator('.bl-line__text', { hasText: line })).toHaveCount(1);
  for (const line of await page.locator('.bl-line__text').allInnerTexts()) expect(line).toBe(upper(line));
  const app = (await game(page)).lines.find((l) => l.of === 'app')!;
  const truth = (await game(page)).lines.find((l) => l.of === 'truth')!;
  await press(page, 'Голосуємо');
  for (const line of ['Старе піаніно', app.text, truth.text]) {
    await page.waitForTimeout(400);
    await lines(page).filter({ has: page.getByText(line, { exact: true }) }).click();
  }
  await expect(page.getByRole('heading', { name: 'Усі відповіли' })).toBeVisible();
  await press(page, 'Відкриваємо');
  const seen: string[] = [];
  for (let i = 0; i < 8 && (await game(page)).phase === 'open'; i++) {
    seen.push((await page.locator('.bl__page').innerText()).replace(/\s+/g, ' '));
    await page.waitForTimeout(700);
    await page.locator('.dock .btn--primary').click();
  }
  expect(seen.some((s) => s.includes('Старе піаніно') && s.includes('Гравець 2'))).toBe(true);
  expect(seen.some((s) => s.includes(app.text) && s.includes('Це підкинула гра'))).toBe(true);
  expect(seen.some((s) => s.includes('Правда') && s.includes(fact!.answer) && s.includes('За це: Гравець 3'))).toBe(true);
  await expect(page.locator('.bl-table li').first()).toHaveAttribute('aria-label', /Гравець 3.*2 бали/);

  // Another one chooses, and what has been played is not offered.
  await press(page, 'Далі');
  await expect(page.getByRole('heading', { name: 'Обирає Гравець 2' })).toBeVisible();
  await expect(page.locator('.course__said')).toHaveText(/Факт 2\sіз\s3/);
  await page.reload();
  await page.locator('.game-tile--fibs').click();
  await page.getByRole('button', { name: 'Продовжити' }).click();
  await choose(page);
  await expect.poll(async () => (await game(page)).cats.length).toBe(2);
  expect(new Set((await game(page)).cats).size).toBe(2);

  await page.getByRole('button', { name: 'Меню гри' }).click();
  await page.getByRole('button', { name: 'Закінчити гру' }).click();
  await expect(page.getByRole('heading', { name: 'Перемагає Гравець 3' })).toBeVisible();
  await press(page, 'Ще раз');
  await expect(page.locator('.course__said')).toHaveText(/Факт 1\sіз\s3/);
});

test('a category that does not come says so, and another try works', async ({ page }) => {
  await openGame(page, 'fibs', 5);
  await page.route(/content\/uk\/|\/assets\//, (r) => r.abort());
  await press(page, 'Почати');
  await choose(page);
  await expect(page.getByText('Не вдалося завантажити факти. Перевірте інтернет.')).toBeVisible();
  await page.unroute(/content\/uk\/|\/assets\//);
  await expect(page.getByRole('heading', { name: 'Обирає Гравець 1' })).toBeVisible();
});

test('what is written waits under the cover; another fact asks first and goes back to the table', async ({ page }) => {
  await openGame(page, 'fibs', 5);
  await press(page, 'Почати');
  await choose(page);
  await press(page, 'Брешемо');
  await uncover(page);
  await page.locator('.write__field').fill('маленький гвинтик');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await covered(page);
  expect(await text(page)).not.toContain('гвинтик');
  await page.waitForTimeout(950); // a page that has just covered itself sleeps for a moment
  await uncover(page);
  await expect(page.locator('.write__field')).toHaveValue('маленький гвинтик');
  await writeAndPass(page, 'маленький гвинтик');
  const was = (await game(page)).fact!.at;
  await page.getByRole('button', { name: 'Меню гри' }).click();
  await page.getByRole('button', { name: 'Інший факт' }).click();
  await page.waitForTimeout(500);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Інший факт' }).click();
  await expect(page.getByRole('button', { name: 'Брешемо' })).toBeVisible();
  expect((await game(page)).fact!.at).not.toBe(was);
  await press(page, 'Брешемо');
  await expect(page.locator('.bl-mark.is-in')).toHaveCount(0);
});

test.describe('a room', () => {
  let relay: FakeRelay;
  test.beforeAll(async () => {
    relay = await startRelay();
  });
  test.afterEach(hangUp);
  test.afterAll(() => relay.close());

  test('one chooses on their own phone, all write and vote at once', async ({ browser }, info) => {
    test.setTimeout(240_000);
    const { phones } = await openTable(browser, (info.project as unknown as { use: Record<string, unknown> }).use, relay, 'fibs', ['Олена', 'Тарас', 'Іван', 'Софія']);
    const [a, b, c, d] = phones as [Page, Page, Page, Page];
    await press(a, 'Почати');
    await expect(b.getByRole('heading', { name: 'Олена обирає категорію' })).toBeVisible(SLOW);
    await expect(b.locator('.fi-cat')).toHaveCount(0);
    await expect(a.getByRole('heading', { name: 'Обери категорію' })).toBeVisible();
    await choose(a, 1);
    for (const p of phones) await expect(p.locator('.role-card--cover')).toBeVisible(SLOW);
    const fact = b.locator('.fi-over .fi-fact');
    const first = await fact.innerText();
    for (const p of phones) await expect(p.locator('.fi-over .fi-fact')).toHaveText(first);
    // Somebody knows it: everybody gets another one.
    await uncover(b);
    await b.getByRole('button', { name: 'Знаю відповідь' }).click();
    for (const p of [a, c, d]) await expect.poll(async () => (await p.locator('.fi-over .fi-fact').innerText()) !== first, SLOW).toBe(true);
    for (const [p, made] of [[a, 'кавун у капелюсі'], [b, 'старе піаніно'], [c, 'мокрий рушник'], [d, 'рожевий цвях']] as const) {
      await uncover(p);
      await writeAndPass(p, made);
    }
    for (const p of phones) await expect(p.locator('.bl-line')).toHaveCount(5, SLOW);
    await expect(lines(b).filter({ hasText: 'Старе піаніно' })).toBeDisabled();
    for (const [p, line] of [[a, 'Мокрий рушник'], [b, 'Кавун у капелюсі'], [c, 'Кавун у капелюсі'], [d, 'Кавун у капелюсі']] as const) {
      await lines(p).filter({ hasText: line }).click();
      await p.getByRole('button', { name: /^Голосую за/ }).click();
    }
    for (const p of phones) await expect(p.getByText('За це: Олена')).toBeVisible(SLOW);
    for (let i = 0; i < 8 && !(await c.locator('.bl-table').isVisible()); i++) {
      await a.waitForTimeout(900);
      await a.locator('.dock .btn--primary').click();
      await a.waitForTimeout(500);
    }
    for (const p of phones) await expect(p.locator('.bl-table li').first()).toHaveAttribute('aria-label', /Олена.*3 бали/, SLOW);
    await press(a, 'Далі', SLOW);
    // The next one chooses; the admin may do it for them.
    await expect(b.getByRole('heading', { name: 'Обери категорію' })).toBeVisible(SLOW);
    await expect(c.getByRole('heading', { name: 'Тарас обирає категорію' })).toBeVisible(SLOW);
    await press(a, 'Оберу я');
    await choose(a);
    for (const p of phones) await expect(p.locator('.role-card--cover')).toBeVisible(SLOW);

    await a.getByRole('button', { name: 'Меню гри' }).click();
    await a.getByRole('button', { name: 'Закінчити гру' }).click();
    await breathe(a);
    await a.getByRole('alertdialog').getByRole('button', { name: 'Закінчити гру' }).click();
    for (const p of phones) await expect(p.getByRole('heading', { name: 'Перемагає Олена' })).toBeVisible(SLOW);
  });
});
