import { test, expect } from '@playwright/test';
import { clearStorage, dealAll, holdAndRead, holdButton, setPlayers } from './helpers';

test.beforeEach(async ({ page }) => {
  await clearStorage(page);
});

test('full round: one spy, everyone else sees the same location, reveal matches', async ({ page }) => {
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await setPlayers(page, 5);
  await page.getByRole('button', { name: 'Роздати ролі' }).click();
  const cards = await dealAll(page, 5);

  const spies = cards.filter((c) => c.title === 'Ти шпигун');
  const civ = cards.filter((c) => c.title !== 'Ти шпигун');
  expect(spies).toHaveLength(1);
  expect(new Set(civ.map((c) => c.title)).size).toBe(1);
  // Same template: every card has a "Тема: …" note line and the same footprint.
  for (const c of cards) expect(c.note.startsWith('Тема: ')).toBe(true);
  expect(new Set(cards.map((c) => `${c.box.width}x${c.box.height}`)).size).toBe(1);

  await expect(page.getByText('Покладіть телефон посеред столу')).toBeVisible();
  await page.waitForTimeout(500); // the ready button ignores taps for 450 ms after the last card
  await page.getByRole('button', { name: /Почати раунд/ }).click();
  await holdButton(page, /Завершити й розкрити/);
  await expect(page.locator('.reveal__location')).toHaveText(civ[0]!.title);
});

test('"next" stays disabled until the card was seen; a quick double tap cannot open the next card', async ({ page }) => {
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await setPlayers(page, 3);
  await page.getByRole('button', { name: 'Роздати ролі' }).click();
  await expect(page.locator('.deal__next')).toBeDisabled();
  // A brush shorter than the hold delay reveals nothing.
  const pad = page.locator('.reveal-pad');
  await pad.click();
  await expect(page.locator('.role-card:not(.role-card--cover)')).toHaveCount(0);
  await holdAndRead(page);
  await page.locator('.deal__next').click();
  // Immediately press the pad again: inside the hand-over guard nothing opens.
  const b = (await pad.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(200);
  await expect(page.locator('.role-card:not(.role-card--cover)')).toHaveCount(0);
  await page.mouse.up();
  await expect(page.locator('.deal__count')).toContainText('2/3');
});

test('reload in the middle of the deal resumes on the hand-over screen, never on an open card', async ({ page }) => {
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await setPlayers(page, 4);
  await page.getByRole('button', { name: 'Роздати ролі' }).click();
  await holdAndRead(page);
  await page.locator('.deal__next').click();
  await page.reload();
  await expect(page.getByText('Раунд не завершено')).toBeVisible();
  await expect(page.getByText('Роздача: 2/4')).toBeVisible();
  await page.getByRole('button', { name: 'Продовжити' }).click();
  await expect(page.locator('.deal__count')).toContainText('2/4');
  await expect(page.locator('.role-card:not(.role-card--cover)')).toHaveCount(0);
});

test('back during the deal asks before leaving', async ({ page }) => {
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await page.getByRole('button', { name: 'Роздати ролі' }).click();
  await page.goBack();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await page.getByRole('button', { name: 'Продовжити гру' }).click();
  await expect(page.locator('.deal')).toBeVisible();
  await page.goBack();
  await page.getByRole('button', { name: 'Вийти з гри' }).click();
  await expect(page.getByRole('button', { name: 'Нова гра' })).toBeVisible();
});

test('large group: 30 players deal through without errors', async ({ page }) => {
  test.setTimeout(180_000);
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await page.getByRole('button', { name: '20', exact: true }).click();
  await setPlayers(page, 30);
  await expect(page.locator('.block__count').nth(1)).toContainText('4');
  await page.getByRole('button', { name: 'Роздати ролі' }).click();
  const cards = await dealAll(page, 30);
  expect(cards.filter((c) => c.title === 'Ти шпигун')).toHaveLength(4);
});

test('re-check is public: the round screen shows who looked', async ({ page }) => {
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await setPlayers(page, 3);
  await page.getByRole('button', { name: 'Роздати ролі' }).click();
  await dealAll(page, 3);
  await page.waitForTimeout(500); // the ready button ignores taps for 450 ms after the last card
  await page.getByRole('button', { name: /Почати раунд/ }).click();
  await page.getByRole('button', { name: 'Моя роль' }).click();
  await page.getByRole('button', { name: 'Гравець 2' }).click();
  await holdAndRead(page);
  await page.getByRole('button', { name: 'Готово' }).click();
  await expect(page.getByText('Перевіряли роль: Гравець 2 ×1')).toBeVisible();
});

test('the public location list contains the answer', async ({ page }) => {
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await setPlayers(page, 3);
  await page.getByRole('button', { name: 'Роздати ролі' }).click();
  const cards = await dealAll(page, 3);
  const answer = cards.find((c) => c.title !== 'Ти шпигун')!.title;
  await page.waitForTimeout(500); // the ready button ignores taps for 450 ms after the last card
  await page.getByRole('button', { name: /Почати раунд/ }).click();
  await page.getByRole('button', { name: 'Локації' }).click();
  await expect(page.locator('.loc-grid li', { hasText: answer }).first()).toBeVisible();
});

test('corrupted storage does not break the app', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem('shpyhun.v1.settings', '{not json');
    localStorage.setItem('shpyhun.v1.setup', JSON.stringify({ count: 'many', moduleIds: [{}], __proto__: { x: 1 } }));
    localStorage.setItem('shpyhun.v1.game', JSON.stringify({ v: 1, players: ['a'], spies: [5] }));
  });
  await page.reload();
  await expect(page.getByRole('button', { name: 'Нова гра' })).toBeVisible();
  await expect(page.locator('.notice')).toContainText('не вдалося прочитати');
});
