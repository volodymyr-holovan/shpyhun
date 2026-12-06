import { test, expect } from '@playwright/test';
import { clearStorage, confirmButton, dealAll, openSpy, passOn, setPlayers, swipeOver, tapAndRead } from './helpers';

test.beforeEach(async ({ page }) => {
  await clearStorage(page);
});

test('full round: one spy, everyone else sees the same location, reveal matches', async ({ page }) => {
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await setPlayers(page, 5);
  await page.getByRole('button', { name: 'Роздати ролі' }).click();
  const cards = await dealAll(page, 5);

  const spies = cards.filter((c) => c.title === 'Шпигун');
  const civ = cards.filter((c) => c.title !== 'Шпигун');
  expect(spies).toHaveLength(1);
  expect(new Set(civ.map((c) => c.title)).size).toBe(1);
  // Same template: every card has a "Тема: …" note line and the same footprint (the role word
  // is «Шпигун» for every spy, set at the deal's one size).
  for (const c of cards) expect(c.note.startsWith('Тема: ')).toBe(true);
  expect(new Set(cards.map((c) => `${c.box.width}x${c.box.height}`)).size).toBe(1);

  await expect(page.getByText('Покладіть телефон посеред столу')).toBeVisible();
  await page.waitForTimeout(500); // the ready button ignores taps for 450 ms after the last card
  await page.getByRole('button', { name: /Почати раунд/ }).click();
  await confirmButton(page, /Завершити й розкрити/, 'Показати');
  await expect(page.locator('.reveal__location')).toHaveText(civ[0]!.title);
});

test('the role stays until passed; the opening tap cannot pass; a swipe opens nothing', async ({ page }) => {
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await setPlayers(page, 3);
  await page.getByRole('button', { name: 'Роздати ролі' }).click();
  // The cover has no pass button; a swipe across the pad reveals nothing.
  await expect(page.locator('.pass')).toHaveCount(0);
  await page.waitForTimeout(500);
  await swipeOver(page);
  await expect(page.locator('.role-card:not(.role-card--cover)')).toHaveCount(0);
  // Open the card and tap «Передати» right away, in one step in the page, so a slow runner
  // cannot reach the button only after it armed: the tap must do nothing.
  await page.waitForTimeout(500); // the hand-over guard
  const armedAtClick = await page.evaluate(async () => {
    const pad = document.querySelector<HTMLElement>('.reveal-pad')!;
    const r = pad.getBoundingClientRect();
    const at = { bubbles: true, isPrimary: true, button: 0, pointerId: 7, pointerType: 'touch', clientX: r.x + 20, clientY: r.y + 20 };
    pad.dispatchEvent(new PointerEvent('pointerdown', at));
    pad.dispatchEvent(new PointerEvent('pointerup', at));
    await new Promise((ok) => requestAnimationFrame(() => ok(null)));
    const b = document.querySelector<HTMLButtonElement>('.pass')!;
    const armed = b.classList.contains('is-armed');
    b.click();
    return armed;
  });
  expect(armedAtClick).toBe(false);
  await expect(page.locator('.deal__count')).toContainText('1 з 3');
  await expect(page.locator('.role-card:not(.role-card--cover)')).toHaveCount(1);
  // Pass, then tap the next pad at once, in one step in the page (a double tap): inside the
  // hand-over guard nothing opens, however slow the runner is.
  await expect(page.locator('.pass')).toHaveClass(/is-armed/);
  await page.evaluate(async () => {
    document.querySelector<HTMLButtonElement>('.pass')!.click();
    await new Promise((ok) => requestAnimationFrame(() => ok(null)));
    const pad = document.querySelector<HTMLElement>('.reveal-pad')!;
    const r = pad.getBoundingClientRect();
    const at = { bubbles: true, isPrimary: true, button: 0, pointerId: 8, pointerType: 'touch', clientX: r.x + 20, clientY: r.y + 20 };
    pad.dispatchEvent(new PointerEvent('pointerdown', at));
    pad.dispatchEvent(new PointerEvent('pointerup', at));
  });
  await expect(page.locator('.deal__count')).toContainText('2 з 3');
  await page.waitForTimeout(250);
  await expect(page.locator('.role-card:not(.role-card--cover)')).toHaveCount(0);
});

test('leaving the app hides an open role; the player can still pass, a second look is public', async ({ page }) => {
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await setPlayers(page, 3);
  await page.getByRole('button', { name: 'Роздати ролі' }).click();
  await tapAndRead(page);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.locator('.role-card:not(.role-card--cover)')).toHaveCount(0);
  await expect(page.getByText('Роль сховано')).toBeVisible();
  await expect(page.getByText('Ще один погляд побачать усі.')).toBeVisible();
  await passOn(page);
  await expect(page.locator('.deal__count')).toContainText('2 з 3');
});

test('reload in the middle of the deal resumes on the hand-over screen, never on an open card', async ({ page }) => {
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await setPlayers(page, 4);
  await page.getByRole('button', { name: 'Роздати ролі' }).click();
  await tapAndRead(page);
  await passOn(page);
  // Player 2 opens the card, then the page reloads with it open.
  await tapAndRead(page);
  await page.reload();
  await expect(page.locator('.game-tile--spy')).toContainText('Незавершена гра');
  await openSpy(page);
  await expect(page.getByText('Раунд не завершено')).toBeVisible();
  await expect(page.getByText('Роздача: 2/4')).toBeVisible();
  await page.getByRole('button', { name: 'Продовжити' }).click();
  await expect(page.locator('.deal__count')).toContainText('2 з 4');
  await expect(page.locator('.role-card:not(.role-card--cover)')).toHaveCount(0);
  await expect(page.getByText('Роль сховано')).toBeVisible();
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
  await setPlayers(page, 30);
  await expect(page.locator('.row', { hasText: 'Шпигуни' })).toContainText('4 · авто');
  await page.getByRole('button', { name: 'Роздати ролі' }).click();
  const cards = await dealAll(page, 30);
  expect(cards.filter((c) => c.title === 'Шпигун')).toHaveLength(4);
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
  await tapAndRead(page, false);
  await page.getByRole('button', { name: 'Готово' }).click();
  await expect(page.getByText('Перевіряли роль: Гравець 2 ×1')).toBeVisible();
});

test('the public location list contains the answer', async ({ page }) => {
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await setPlayers(page, 3);
  await page.getByRole('button', { name: 'Роздати ролі' }).click();
  const cards = await dealAll(page, 3);
  const answer = cards.find((c) => c.title !== 'Шпигун')!.title;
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
  await expect(page.locator('.notice')).toContainText('не вдалося прочитати');
  await openSpy(page);
  await expect(page.getByRole('button', { name: 'Нова гра' })).toBeVisible();
});
