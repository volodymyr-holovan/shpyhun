/** Phones in one online room, over the local fake relay (relay.ts). */
import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { redirectRelays, type FakeRelay } from './relay';

/** Something that goes over the relays, on a busy machine. */
export const SLOW = { timeout: 40_000 };
export const PLAY = 'Грати з різних пристроїв';

/** After each test, one that failed as well: phones left open go on playing and slow the next test down. */
export const hangUp = ({ browser }: { browser: Browser }): Promise<unknown> => Promise.all(browser.contexts().map((c) => c.close()));

export async function device(browser: Browser, use: Record<string, unknown>, relay: FakeRelay): Promise<BrowserContext> {
  // The production CSP lists only the public relays; the test points the sockets at the local fake.
  const context = await browser.newContext({ ...use, bypassCSP: true, serviceWorkers: 'block' });
  await redirectRelays(context, relay.port);
  return context;
}

/** From the menu to the door of a game's rooms. */
export async function entry(context: BrowserContext, game: string): Promise<Page> {
  const page = await context.newPage();
  await page.goto('/');
  await page.locator(`.game-tile--${game}`).click();
  await page.getByRole('button', { name: PLAY }).click();
  await expect(page.locator('#online-code')).toBeVisible();
  return page;
}

export async function join(page: Page, name: string, code: string): Promise<void> {
  await page.locator('#online-name').fill(name);
  await page.locator('#online-code').fill(code);
  await page.getByRole('button', { name: 'Приєднатися' }).click();
}

export interface Table {
  code: string;
  /** The first one is the admin's. */
  phones: Page[];
  contexts: BrowserContext[];
}

/** The first of `names` opens the room, the others join it one after another. */
export async function openTable(browser: Browser, use: Record<string, unknown>, relay: FakeRelay, game: string, names: readonly string[]): Promise<Table> {
  const contexts = await Promise.all(names.map(() => device(browser, use, relay)));
  const phones = await Promise.all(contexts.map((c) => entry(c, game)));
  const a = phones[0]!;
  await a.locator('#online-name').fill(names[0]!);
  await a.getByRole('button', { name: 'Створити кімнату' }).click();
  const hero = a.locator('.online-code-hero');
  await expect(hero).toHaveText(/^[0-9A-Z]{5}$/, SLOW);
  const code = ((await hero.textContent()) ?? '').trim();
  for (const [i, p] of phones.entries()) {
    if (i === 0) continue;
    await join(p, names[i]!, code);
    await expect(p.locator('.online-code-hero')).toHaveText(code, SLOW);
  }
  return { code, phones, contexts };
}

/** Opens the own card and hides it again; what is on it. */
export async function look(page: Page): Promise<string> {
  await expect(page.locator('.reveal-pad')).toBeEnabled(SLOW);
  await page.locator('.reveal-pad').click();
  const title = page.locator('.role-card:not(.role-card--cover) .role-card__title');
  await expect(title).toBeVisible();
  const text = ((await title.textContent()) ?? '').trim();
  const hide = page.getByRole('button', { name: 'Сховати' });
  await expect(hide).toHaveClass(/is-armed/);
  await hide.click();
  await expect(page.locator('.role-card:not(.role-card--cover)')).toHaveCount(0);
  return text;
}
