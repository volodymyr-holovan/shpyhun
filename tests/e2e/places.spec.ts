import { expect, test, type Locator, type Page } from '@playwright/test';
import { breathe, openSpy } from './helpers';

/**
 * «Back» finds a list where it was left (core/ui/nav.ts): the page, the open sheet and what was typed into
 * the search. A screen that is opened anew begins at its top.
 */
const down = (page: Page) => page.evaluate(() => window.scrollY);
/** The row is moved to the middle of the screen, the way a thumb would do it, and tapped. */
async function tapFarRow(page: Page, row: Locator): Promise<number> {
  await row.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await breathe(page);
  // The place at the tap itself: the test's own click may still move a row out from under the bar.
  await page.evaluate(() => addEventListener('click', () => Object.assign(window, { tappedAt: scrollY }), { capture: true, once: true }));
  await row.click();
  const y = await page.evaluate(() => (window as unknown as { tappedAt: number }).tappedAt);
  expect(y).toBeGreaterThan(100);
  return y;
}

test('the list of Spy’s sets stays where it was, and so does its search', async ({ page }) => {
  await page.goto('/');
  await openSpy(page);
  await page.getByRole('button', { name: 'Набори' }).click();
  const rows = page.locator('.lib-item .row');
  const y = await tapFarRow(page, rows.nth(9));
  await expect(page.locator('.screen--module')).toBeVisible();
  expect(await down(page)).toBe(0);
  await page.getByRole('button', { name: 'Назад' }).click();
  await expect(page.locator('.screen--library')).toBeVisible();
  expect(await down(page)).toBe(y);

  // The phone's own «back», with something typed.
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole('searchbox').fill('а');
  const found = await rows.count();
  const y2 = await tapFarRow(page, rows.nth(found - 3));
  await expect(page.locator('.screen--module')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('searchbox')).toHaveValue('а');
  expect(await down(page)).toBe(y2);

  // Opened anew, it is new.
  await page.getByRole('button', { name: 'Назад' }).click();
  await page.getByRole('button', { name: 'Набори' }).click();
  await expect(page.getByRole('searchbox')).toHaveValue('');
  expect(await down(page)).toBe(0);
});

test('the sheet of sets is open and in its place on the way back from the library', async ({ page }) => {
  await page.goto('/');
  await openSpy(page);
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await page.locator('.say', { hasText: 'Набір' }).or(page.locator('.say', { hasText: 'набор' })).first().click();
  const sheet = page.getByRole('dialog');
  await expect(sheet).toBeVisible();
  const list = sheet.locator('.sheet__body');
  await list.evaluate((e) => (e.scrollTop = 1e6));
  const y = await list.evaluate((e) => e.scrollTop);
  expect(y).toBeGreaterThan(100);
  await breathe(page);
  await sheet.getByRole('button', { name: 'Змінити набори' }).click();
  await expect(page.locator('.screen--library')).toBeVisible();
  await expect(sheet).toHaveCount(0);
  await page.goBack();
  await expect(sheet).toBeVisible();
  expect(Math.abs((await list.evaluate((e) => e.scrollTop)) - y)).toBeLessThanOrEqual(1);
  // It is a sheet like any other: «back» closes it and the setup stays.
  await page.goBack();
  await expect(sheet).toHaveCount(0);
  await expect(page.locator('.screen--setup')).toBeVisible();
});

test('the rules of «Мафія» stay where the roles were opened', async ({ page }) => {
  await page.goto('/');
  await page.locator('.game-tile--mafia').first().click();
  await page.getByRole('button', { name: 'Правила' }).click();
  const y = await tapFarRow(page, page.locator('.mg-rules__roles'));
  await expect(page.locator('.screen--mafia-roles')).toBeVisible();
  await page.goBack();
  await expect(page.locator('.mg-rules__roles')).toBeVisible();
  expect(await down(page)).toBe(y);
});
