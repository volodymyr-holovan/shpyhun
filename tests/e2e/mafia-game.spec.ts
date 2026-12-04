import { test, expect, type Page } from '@playwright/test';

/** A 5-player table with a human host, no voice: the fastest path through a whole night. */
async function startHostGame(page: Page) {
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem(
      'shpyhun.v1.mafia:setup',
      JSON.stringify({ useNames: false, count: 5, mafia: 0, roles: ['doctor', 'commissar'], host: 'host', voiceHost: false, voicePhone: true, timer: 0, rules: {} }),
    );
  });
  await page.reload();
  await page.locator('.game-tile--mafia').click();
  await page.getByText('Як минулого разу').click();
  await expect(page.locator('.mg-deal')).toBeVisible();
}

async function hold(page: Page, locator: ReturnType<Page['locator']>, ms: number) {
  await expect(locator).toBeVisible();
  const b = (await locator.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(ms);
  await page.mouse.up();
}

async function dealAll(page: Page, n: number): Promise<string[]> {
  const roles: string[] = [];
  for (let i = 0; i < n; i++) {
    await expect(page.locator('.mg-deal__count')).toContainText(`${i + 1}/${n}`);
    await page.waitForTimeout(500); // the hand-over guard
    await hold(page, page.locator('.mg-deal__controls .reveal-pad'), 450);
    const name = page.locator('.mcard__name');
    await expect(name).toBeVisible();
    roles.push(((await name.textContent()) ?? '').trim());
    const pass = page.locator('.pass');
    await expect(pass).toHaveClass(/is-armed/);
    await pass.click();
  }
  return roles;
}

test('host mode: deal, hand-off, Day 1 without a vote, a full night, the morning', async ({ page }) => {
  await startHostGame(page);
  const roles = await dealAll(page, 5);
  expect(roles.sort()).toEqual(['Комісар', 'Лікар', 'Мафія', 'Мирний житель', 'Мирний житель']);

  // The phone goes to the host.
  await expect(page.getByText('Передайте телефон ведучому')).toBeVisible();
  await hold(page, page.getByRole('button', { name: /Я ведучий/ }), 900);

  // Day 1: nobody is nominated.
  await expect(page.locator('.mg-bar__day')).toHaveText('День 1');
  await page.getByRole('button', { name: 'До голосування' }).click();
  await page.getByRole('button', { name: 'Без кандидатів' }).click();
  await expect(page.getByText('Сьогодні ніхто не залишає гру')).toBeVisible();
  await page.getByRole('button', { name: 'Настає ніч' }).click();

  // Night 1, read by the host: mafia, doctor, commissar.
  for (const role of ['Мафія', 'Лікар', 'Комісар']) {
    await expect(page.locator('.mg-hoststep__role')).toHaveText(role);
    await page.locator('.mg-pick:not([disabled])').first().click();
    await hold(page, page.locator('.mg-picker__confirm button'), 800);
    await expect(page.locator('.mg-answer')).toBeVisible();
    await page.getByRole('button', { name: /^Далі/ }).click();
  }
  await page.getByRole('button', { name: 'До ранку' }).click();
  await expect(page.locator('.mg-paper__kicker')).toContainText('День 2');
});

test('the role table is only at night and behind a hold', async ({ page }) => {
  await startHostGame(page);
  await dealAll(page, 5);
  await hold(page, page.getByRole('button', { name: /Я ведучий/ }), 900);
  // Day screens are public: no table there.
  await expect(page.getByRole('button', { name: 'Стіл' })).toHaveCount(0);
  await page.getByRole('button', { name: 'До голосування' }).click();
  await page.getByRole('button', { name: 'Без кандидатів' }).click();
  await page.getByRole('button', { name: 'Настає ніч' }).click();
  await expect(page.locator('.mg-table')).toHaveCount(0);
  await hold(page, page.getByRole('button', { name: 'Стіл' }), 1300);
  await expect(page.locator('.mg-table li')).toHaveCount(5);
});

test('a reload in the middle of the deal never reopens a card', async ({ page }) => {
  await startHostGame(page);
  await page.waitForTimeout(500);
  await hold(page, page.locator('.mg-deal__controls .reveal-pad'), 450);
  await expect(page.locator('.mcard__name')).toBeVisible();
  await page.reload();
  await page.locator('.game-tile--mafia').click();
  await page.getByRole('button', { name: 'Продовжити' }).click();
  await expect(page.locator('.mcard__name')).toHaveCount(0);
  await expect(page.getByText('Роль сховано')).toBeVisible();
});

test('phone mode: the narrated night stays black outside the window and reaches the morning', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem(
      'shpyhun.v1.mafia:setup',
      JSON.stringify({ useNames: false, count: 5, mafia: 0, roles: ['doctor', 'commissar'], host: 'phone', voiceHost: false, voicePhone: false, timer: 0, rules: { firstNightKill: true } }),
    );
  });
  await page.reload();
  await page.locator('.game-tile--mafia').click();
  await page.getByText('Як минулого разу').click();
  for (let i = 0; i < 5; i++) {
    await page.clock.runFor(600);
    await hold(page, page.locator('.mg-deal__controls .reveal-pad'), 450);
    await page.clock.runFor(1000);
    await page.locator('.pass.is-armed').click();
  }
  // Night 1 comes first with the variant; the phone asks to be laid down, then speaks.
  await expect(page.getByText('Покладіть телефон посередині')).toBeVisible();
  await hold(page, page.getByRole('button', { name: 'Почати ніч' }), 900);
  await expect(page.locator('.mg-night--dark')).toBeVisible();
  await expect(page.locator('.mg-picker')).toHaveCount(0);
  // Through the intro and the mafia's wake lines into its window: the picker shows for the woken.
  for (let k = 0; k < 40 && !(await page.locator('.mg-picker').count()); k++) await page.clock.runFor(1000);
  await expect(page.locator('.mg-window__ask')).toHaveText('Кого вбиваєте?');
  await page.locator('.mg-pick:not([disabled])').first().click();
  await hold(page, page.locator('.mg-picker__confirm button'), 800);
  await expect(page.locator('.mg-picker')).toHaveCount(0);
  // The rest of the night runs by itself.
  for (let k = 0; k < 200 && !(await page.locator('.mg-paper').count()); k++) await page.clock.runFor(1000);
  // The morning, or the end if the first pick happened to be the mafioso himself.
  await expect(page.locator('.mg-paper__kicker')).toHaveText(/Ранковий випуск|Останній випуск/);
});
