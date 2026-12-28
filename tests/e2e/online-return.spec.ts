/**
 * Coming back to a room (docs/concepts/07-online.md §18) on real pages over the local fake relay: the
 * code during a game, a closed page offered the way back, another device with the same name and code,
 * and never the seat of somebody who is there.
 */
import { test, expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { redirectRelays, startRelay, type FakeRelay } from './relay';
import { openSpy } from './helpers';
import { hangUp } from './rooms';

let relay: FakeRelay;
test.beforeAll(async () => {
  relay = await startRelay();
});
test.afterEach(hangUp);
test.afterAll(async () => {
  await relay.close();
});

const SLOW = { timeout: 40_000 };
const PLAY = 'Грати з різних пристроїв';

async function device(browser: Browser, use: Record<string, unknown>): Promise<BrowserContext> {
  const context = await browser.newContext({ ...use, bypassCSP: true, serviceWorkers: 'block' });
  await redirectRelays(context, relay.port);
  return context;
}

async function entry(context: BrowserContext): Promise<Page> {
  const page = await context.newPage();
  await page.goto('/');
  await openSpy(page);
  await page.getByRole('button', { name: PLAY }).click();
  await expect(page.locator('#online-code')).toBeVisible();
  return page;
}

async function join(page: Page, name: string, code: string): Promise<void> {
  await page.locator('#online-name').fill(name);
  await page.locator('#online-code').fill(code);
  await page.getByRole('button', { name: 'Приєднатися' }).click();
}

/** Opens the own card and hides it again. */
async function look(page: Page): Promise<string> {
  await expect(page.locator('.reveal-pad')).toBeEnabled(SLOW);
  await page.locator('.reveal-pad').click();
  const title = page.locator('.role-card:not(.role-card--cover) .role-card__title');
  await expect(title).toBeVisible();
  const text = ((await title.textContent()) ?? '').trim();
  const hide = page.getByRole('button', { name: 'Сховати' });
  await expect(hide).toHaveClass(/is-armed/);
  await hide.click();
  return text;
}

/** Three phones in the middle of a round; `card`: what Тарас has read on theirs. */
async function table(browser: Browser, use: Record<string, unknown>) {
  const A = await device(browser, use);
  const B = await device(browser, use);
  const C = await device(browser, use);

  const a = await entry(A);
  await a.locator('#online-name').fill('Олена');
  await a.getByRole('button', { name: 'Створити кімнату' }).click();
  await expect(a.locator('.online-code-hero')).toHaveText(/^[0-9A-Z]{5}$/, SLOW);
  const code = ((await a.locator('.online-code-hero').textContent()) ?? '').trim();
  const b = await entry(B);
  await join(b, 'Тарас', code);
  const c = await entry(C);
  await join(c, 'Іван', code);
  await expect(a.locator('.people__row')).toHaveCount(3, SLOW);
  await a.getByRole('button', { name: /Роздати/ }).click();
  await look(a);
  const card = await look(b);
  await look(c);
  for (const p of [a, b, c]) await expect(p.getByRole('button', { name: 'Моя роль' })).toBeVisible(SLOW);
  return { A, B, C, a, b, c, code, card };
}

test('online: the code during a game, a closed page back by one tap, the seat to another device', async ({ browser }, info) => {
  test.setTimeout(240_000);
  const use = (info.project as unknown as { use: Record<string, unknown> }).use;
  const { A, B, C, a, c, code, card, ...rest } = await table(browser, use);
  let { b } = rest;

  // 1. Everybody can read the code out during the game.
  for (const p of [a, c]) {
    await expect(p.locator('.conn .conn__code')).toHaveText(code);
    await p.locator('.conn').click();
    await expect(p.getByRole('dialog').locator('.online-code-hero')).toHaveText(code);
    await expect(p.getByRole('button', { name: 'Скопіювати код' })).toBeVisible();
    await p.getByRole('dialog').getByRole('button', { name: 'Закрити' }).first().click();
  }

  // 2. The page was closed: the menu offers the way back, and one tap leads to the same card.
  await b.goto('about:blank');
  await b.close();
  b = await B.newPage();
  await b.goto('/');
  const back = b.locator('.notice--back');
  await expect(back).toContainText(`гра триває без тебе. Кімната ${code}`);
  await back.getByRole('button', { name: 'Повернутися' }).click();
  await expect(b.getByRole('button', { name: 'Моя роль' })).toBeVisible(SLOW);
  await b.getByRole('button', { name: 'Моя роль' }).click();
  expect(await look(b)).toBe(card);
  await expect(a.locator('.people__row')).toHaveCount(0);

  // 3. Somebody of the same name while the player is there: a newcomer, the seat is not touched.
  const D = await device(browser, use);
  const d = await entry(D);
  await join(d, 'Тарас', code);
  await expect(d.getByText(/наступн/i).first()).toBeVisible(SLOW);
  await expect(b.getByRole('button', { name: 'Моя роль' })).toBeVisible();
  await D.close();

  // 4. The device is gone for good: another one with the same name and code gets the seat and its card.
  await b.goto('about:blank');
  await B.close();
  const E = await device(browser, use);
  const e = await entry(E);
  await join(e, 'тарас', code);
  await expect(e.getByRole('button', { name: 'Моя роль' })).toBeVisible({ timeout: 75_000 });
  await e.getByRole('button', { name: 'Моя роль' }).click();
  expect(await look(e)).toBe(card);

  // 5. The name is there the next time, and can be changed.
  await e.goto('about:blank');
  await e.goto('/');
  await e.locator('.notice--back').getByRole('button', { name: 'Закрити' }).click();
  await expect(e.locator('.notice--back')).toHaveCount(0);
  await openSpy(e);
  await e.getByRole('button', { name: PLAY }).click();
  await expect(e.locator('#online-name')).toHaveValue('тарас');
  await e.locator('#online-name').fill('Тарас Г.');
  await expect(e.locator('#online-name')).toHaveValue('Тарас Г.');
  for (const x of [A, C, E]) await x.close();
});

test('online: a second device that came too early gets the card once the first one is gone', async ({ browser }, info) => {
  test.setTimeout(240_000);
  const use = (info.project as unknown as { use: Record<string, unknown> }).use;
  const { A, B, C, a, code, card } = await table(browser, use);
  // The page with the card is still open behind this one: the room takes the second Тарас for somebody else.
  const D = await device(browser, use);
  const d = await entry(D);
  await join(d, 'Тарас', code);
  await expect(d.getByText(/наступн/i).first()).toBeVisible(SLOW);
  await B.close();
  await d.goto('about:blank');
  await d.goto('/');
  await d.locator('.notice--back').getByRole('button', { name: 'Повернутися' }).click();
  await expect(d.getByRole('button', { name: 'Моя роль' })).toBeVisible({ timeout: 75_000 });
  await d.getByRole('button', { name: 'Моя роль' }).click();
  expect(await look(d)).toBe(card);
  // The table is told: nobody takes a seat in silence.
  await expect(a.locator('.people__row')).toHaveCount(0);
  for (const x of [A, C, D]) await x.close();
});
