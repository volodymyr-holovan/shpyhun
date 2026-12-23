import { test, expect, type Page } from '@playwright/test';
import { breathe, setPlayers } from './helpers';

/** A fresh app, then «Мафія» → «Нова гра». */
async function openMafiaSetup(page: Page): Promise<void> {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('.game-tile--mafia').click();
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await expect(page.locator('.screen--setup')).toBeVisible();
}

/** The roles of the saved game, read from storage (the game screen is not under test here). */
async function dealtRoles(page: Page): Promise<string[]> {
  let roles: string[] = [];
  await expect
    .poll(async () => {
      roles = await page.evaluate(() => {
        const raw = localStorage.getItem('shpyhun.v1.mafia:game');
        return raw ? (JSON.parse(raw).players as { role: string }[]).map((p) => p.role) : [];
      });
      return roles.length;
    })
    .toBeGreaterThan(0);
  return roles;
}

async function deal(page: Page): Promise<void> {
  await page.waitForTimeout(500); // a closed sheet keeps the button under it asleep for 450 ms
  await page.getByRole('button', { name: 'Роздати ролі' }).click();
  await expect(page.locator('.screen--setup')).toHaveCount(0);
  await expect(page.locator('main.screen--game')).toBeVisible();
}

/** A clause of the setup, found by what it says; a tap opens its sheet. */
const clause = (page: Page, text: string | RegExp) => page.locator('.says button', { hasText: text });
const done = async (page: Page) => {
  await page.getByRole('dialog').getByRole('button', { name: 'Готово' }).click();
  await breathe(page);
};

test('the default setup deals 8 players with 2 mafia', async ({ page }) => {
  await openMafiaSetup(page);
  await expect(page.locator('.stepper__value').first()).toHaveText('8');
  await expect(clause(page, 'Серед нас')).toContainText('двоє мафіозі');
  // The host is not one of the eight.
  await expect(clause(page, 'Гру веде')).toContainText('хтось із вас, без ролі');
  await clause(page, 'Серед нас').click();
  await expect(page.getByRole('radio', { name: 'Радимо: 2' })).toHaveAttribute('aria-checked', 'true');
  await done(page);

  await deal(page);
  const roles = await dealtRoles(page);
  expect(roles).toHaveLength(8);
  expect(roles.filter((r) => r === 'mafia' || r === 'don')).toHaveLength(2);
  expect(roles).toContain('doctor');
  expect(roles).toContain('commissar');
});

test('a double tap on «Нова гра» does not deal', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('.game-tile--mafia').click();
  await page.getByRole('button', { name: 'Нова гра' }).dblclick();
  await expect(page.locator('.screen--setup')).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.locator('.screen--setup')).toBeVisible();
});

test('a role switched off is not dealt', async ({ page }) => {
  await openMafiaSetup(page);
  await expect(clause(page, 'У грі')).toContainText('лікар, комісар');
  await clause(page, 'У грі').click();
  const doctor = page.locator('.mg-roles li[data-role="doctor"]');
  await expect(doctor.getByRole('switch')).toBeChecked();
  await doctor.locator('label').click();
  await expect(doctor.getByRole('switch')).not.toBeChecked();
  await done(page);
  await expect(clause(page, 'У грі')).not.toContainText('лікар');

  await deal(page);
  const roles = await dealtRoles(page);
  expect(roles).not.toContain('doctor');
  expect(roles).toContain('commissar');
});

test('a role that cannot be in at 5 players says why', async ({ page }) => {
  await openMafiaSetup(page);
  await setPlayers(page, 5);
  await expect(page.getByText('Цікавіше, коли вас більше.')).toBeVisible();

  await clause(page, 'У грі').click();
  const don = page.locator('.mg-roles li[data-role="don"]');
  // Said before it is switched on, and after.
  await expect(don).toContainText('Поки не в грі: від 7 гравців');
  await don.locator('label').click();
  await expect(don.getByRole('switch')).toBeChecked();
  await expect(don).toContainText('Поки не в грі: від 7 гравців');
  await done(page);
  await expect(page.getByText('Не вмістилися: дон мафії')).toBeVisible();

  await deal(page);
  const roles = await dealtRoles(page);
  expect(roles).toHaveLength(5);
  expect(roles).not.toContain('don');
});

test('the setup is remembered', async ({ page }) => {
  await openMafiaSetup(page);
  await setPlayers(page, 11);
  await clause(page, 'Гру веде').click();
  await page.getByRole('radio', { name: /Телефон/ }).click();
  await done(page);
  // Nobody is the host now, so the host of a moment ago gets a card too.
  await expect(clause(page, 'Гру веде')).toContainText('телефон, грають усі');
  await expect(page.locator('.stepper__value').first()).toHaveText('12');
  await page.waitForTimeout(700); // the save is batched
  await page.reload();
  await page.locator('.game-tile--mafia').click();
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await expect(page.locator('.stepper__value').first()).toHaveText('12');
  await expect(clause(page, 'Гру веде')).toContainText('телефон, грають усі');
});
