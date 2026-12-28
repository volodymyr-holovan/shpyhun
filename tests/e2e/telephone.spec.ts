/** «Зіпсований телефон» on one phone (docs/concepts/16-broken-telephone.md): one chain, a drawing and words in turn. */
import { expect, test, type Page } from '@playwright/test';
import { breathe, setPlayers } from './helpers';
import { covered, openWork, scrawl, strokes } from './telephone';

test.use({ serviceWorkers: 'block' });

type Stored = { phase: string; players: string[]; task: string; links: { by: number; kind: string; text: string }[]; step: number };
const stored = (p: Page): Promise<Stored | null> => p.evaluate(() => JSON.parse(localStorage.getItem('shpyhun.v1.telephone:game') ?? 'null'));
const pass = (p: Page) => p.locator('.pass');

async function open(page: Page, n = 3): Promise<void> {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('.game-tile--telephone').click();
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await setPlayers(page, n);
  await breathe(page);
  await page.getByRole('button', { name: 'Почати' }).click();
  await expect(page.locator('.role-card--cover')).toBeVisible();
}
const give = async (page: Page) => {
  await expect(pass(page)).toHaveClass(/is-armed/);
  await pass(page).click();
};

test('a whole chain: a drawing, words, a drawing, and the show', async ({ page }) => {
  await open(page, 3);
  const g = (await stored(page))!;
  // Nothing of the task is on the cover.
  expect(await page.locator('body').innerText()).not.toContain(g.task);
  await openWork(page);
  await expect(page.locator('.tel-slip')).toContainText(g.task);
  await expect(pass(page)).not.toHaveClass(/is-armed/); // an empty sheet is not passed on
  await scrawl(page, 0.2);
  await scrawl(page, 0.5);
  await expect(strokes(page)).toHaveCount(2);
  await page.getByRole('button', { name: 'Скасувати лінію' }).click();
  await expect(strokes(page)).toHaveCount(1);
  await give(page);

  // The second one sees the drawing and not a word of the task.
  await covered(page);
  await openWork(page);
  await expect(strokes(page)).toHaveCount(1);
  expect(await page.locator('body').innerText()).not.toContain(g.task);
  await page.getByRole('textbox', { name: 'Що тут намальовано?' }).fill('Стара антена');
  await give(page);

  // The third one sees the words and not the drawing.
  await covered(page);
  await openWork(page);
  await expect(page.locator('.tel-slip')).toContainText('Стара антена');
  await expect(strokes(page)).toHaveCount(0);
  await scrawl(page, 0.4);
  await expect(pass(page)).toContainText('Готово');
  await give(page);

  await expect(page.getByRole('heading', { name: 'Усі походили' })).toBeVisible();
  await breathe(page);
  await page.getByRole('button', { name: 'Показати, що вийшло' }).click();
  await expect(page.locator('.tel-slip')).toContainText(g.task);
  await breathe(page);
  await page.getByRole('button', { name: 'Далі' }).click();
  await expect(page.getByText('Стара антена')).toBeVisible();
  while (await page.getByRole('button', { name: 'Далі' }).count()) {
    await breathe(page);
    await page.getByRole('button', { name: 'Далі' }).click();
  }
  await expect(page.getByRole('heading', { name: 'Було' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Стало' })).toBeVisible();
  await expect(page.locator('.tel-thumb')).toHaveCount(2);
  await page.locator('.tel-thumb').first().click();
  await expect(page.locator('.sheet .tel-large')).toBeVisible();
  await page.locator('.sheet').getByRole('button', { name: 'Готово' }).click();
  await breathe(page);
  await page.getByRole('button', { name: 'Ще раунд' }).click();
  await expect(page.locator('.role-card--cover')).toBeVisible();
  const next = (await stored(page))!;
  expect(next.links).toHaveLength(0);
  expect(next.task).not.toBe(g.task);
});

test('the work is hidden when the phone is put away, and kept: under the cover, after a reload, from the menu', async ({ page }) => {
  await open(page, 4);
  const { task } = (await stored(page))!;
  await openWork(page);
  await scrawl(page, 0.3);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.locator('.role-card--cover')).toBeVisible();
  expect(await page.locator('body').innerText()).not.toContain(task);
  await expect(page.locator('.reveal-pad')).toContainText('Продовжити');
  await openWork(page);
  await expect(strokes(page)).toHaveCount(1);
  await page.waitForTimeout(700); // written at rest
  await page.reload();
  await page.locator('.game-tile--telephone').click();
  await page.getByRole('button', { name: 'Продовжити' }).first().click();
  await openWork(page);
  await expect(strokes(page)).toHaveCount(1);
  // The other task is only there before the first line.
  await expect(page.getByRole('button', { name: 'Інше завдання' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Меню гри' }).click();
  await page.locator('.sheet').getByRole('button', { name: 'Почати малюнок спочатку' }).click();
  await openWork(page);
  await expect(strokes(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Інше завдання' }).click();
  await expect.poll(async () => (await stored(page))!.task).not.toBe(task);
});

test('a skipped turn: the next one goes on from what there is', async ({ page }) => {
  await open(page, 3);
  const { task } = (await stored(page))!;
  await openWork(page);
  await page.getByRole('button', { name: 'Меню гри' }).click();
  await page.locator('.sheet').getByRole('button', { name: 'Пропустити чергу' }).click();
  await covered(page);
  await openWork(page);
  await expect(page.locator('.tel-slip')).toContainText(task);
  await expect(page.locator('.paper--live')).toBeVisible();
});

test('the time: what is on the sheet when it is up goes on, nothing is lost', async ({ page }) => {
  await open(page, 3);
  // Before the app reads it: a turn of a minute with three seconds left.
  await page.addInitScript(() => {
    const [game, draft] = ['shpyhun.v1.telephone:game', 'shpyhun.v1.telephone:draft'];
    const g = JSON.parse(localStorage.getItem(game)!);
    localStorage.setItem(game, JSON.stringify({ ...g, sec: 60 }));
    localStorage.setItem(draft, JSON.stringify({ id: g.id, step: 0, text: '', used: 56_000, opened: true }));
  });
  await page.reload();
  await page.locator('.game-tile--telephone').click();
  await page.getByRole('button', { name: 'Продовжити' }).first().click();
  await openWork(page);
  await expect(page.getByRole('timer')).toHaveText(/0:0[1-4]/);
  await scrawl(page, 0.3);
  await expect(page.locator('.paper--live')).toHaveCount(0, { timeout: 6000 });
  await expect(strokes(page)).toHaveCount(1);
  await give(page);
  await covered(page);
  expect((await stored(page))!.links).toHaveLength(1);
});
