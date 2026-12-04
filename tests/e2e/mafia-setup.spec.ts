import { test, expect, type Page } from '@playwright/test';
import { setPlayers } from './helpers';

/** A fresh app, then «Мафія» → «Нова гра». */
async function openMafiaSetup(page: Page): Promise<void> {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('.game-tile--mafia').click();
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await expect(page.locator('.screen--mafia-setup')).toBeVisible();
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
  await page.getByRole('button', { name: 'Роздати ролі' }).click();
  await expect(page.locator('.screen--mafia-setup')).toHaveCount(0);
  await expect(page.locator('main.screen--mafia-game')).toBeVisible();
}

test('the default setup deals 8 players with 2 mafia', async ({ page }) => {
  await openMafiaSetup(page);
  await expect(page.locator('.ms-count .stepper__value')).toHaveText('8');
  await expect(page.getByRole('radio', { name: 'Авто: 2' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('.ms-result')).toHaveText('2 мафіозі · 6 мирних');
  // With a host (the default) the heading says the host is not counted.
  await expect(page.locator('.ms-sec--players .ms-head')).toContainText('без ведучого');

  await deal(page);
  const roles = await dealtRoles(page);
  expect(roles).toHaveLength(8);
  expect(roles.filter((r) => r === 'mafia' || r === 'don')).toHaveLength(2);
  expect(roles).toContain('doctor');
  expect(roles).toContain('commissar');
});

test('a role switched off is not dealt', async ({ page }) => {
  await openMafiaSetup(page);
  const doctor = page.locator('.ms-role[data-role="doctor"]');
  await expect(doctor.getByRole('switch')).toBeChecked();
  await doctor.locator('.ms-role__switch').click();
  await expect(doctor.getByRole('switch')).not.toBeChecked();
  await expect(doctor).toHaveClass(/is-off/);

  await deal(page);
  const roles = await dealtRoles(page);
  expect(roles).not.toContain('doctor');
  expect(roles).toContain('commissar');
});

test('a role that cannot be in at 5 players says why', async ({ page }) => {
  await openMafiaSetup(page);
  await setPlayers(page, 5);
  await expect(page.getByText('Краще від 6 гравців')).toBeVisible();

  const don = page.locator('.ms-role[data-role="don"]');
  await expect(don.locator('.ms-role__why')).toHaveText('від 7 гравців');
  await don.locator('.ms-role__switch').click();
  await expect(don.getByRole('switch')).toBeChecked();
  await expect(don).toHaveClass(/is-skipped/);
  await expect(don.locator('.ms-role__why')).toHaveText('Не в грі: від 7 гравців');

  // The role sheet opens from the row text, not the switch.
  await don.locator('.ms-role__main').click();
  await expect(page.getByRole('dialog', { name: 'Дон мафії' })).toBeVisible();
  await page.getByRole('button', { name: 'Закрити' }).click();
  await expect(don.getByRole('switch')).toBeChecked();

  await deal(page);
  const roles = await dealtRoles(page);
  expect(roles).toHaveLength(5);
  expect(roles).not.toContain('don');
});
