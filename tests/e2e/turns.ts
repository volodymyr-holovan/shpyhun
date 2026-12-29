/** What a player does in every game that goes round the table (src/core/ui/turn.tsx), on one phone and in a room. */
import { expect, type Page } from '@playwright/test';
import { breathe, setPlayers } from './helpers';

export const covered = (p: Page) => expect(p.locator('.role-card--cover')).toBeVisible();
export const text = (p: Page) => p.locator('body').innerText();
export const stored = <T>(p: Page, key: string): Promise<T | null> => p.evaluate((k) => JSON.parse(localStorage.getItem(`shpyhun.v1.${k}`) ?? 'null'), key);

/** Takes the cover off. */
export async function uncover(page: Page): Promise<void> {
  await expect(page.locator('.reveal-pad')).toBeEnabled();
  await page.locator('.reveal-pad').click();
  await expect(page.locator('.role-card--cover')).toHaveCount(0);
}
/** The big button at the bottom, once it is awake. */
export async function pass(page: Page): Promise<void> {
  await expect(page.locator('.pass')).toHaveClass(/is-armed/);
  await page.locator('.pass').click();
}
/** Writes under the cover and hands it on. */
export async function writeAndPass(page: Page, ...lines: string[]): Promise<void> {
  for (const [i, line] of lines.entries()) await page.locator('.write__field').nth(i).fill(line);
  await pass(page);
}
/** A button that sleeps for a moment after the page has changed. */
export async function press(page: Page, name: string | RegExp, options: { timeout?: number } = {}): Promise<void> {
  const b = page.getByRole('button', { name, exact: typeof name === 'string' });
  await expect(b).toBeEnabled(options);
  await breathe(page);
  await b.click(options);
}
/** From an empty phone to the first cover of a game. */
export async function openGame(page: Page, game: string, players?: number): Promise<void> {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator(`.game-tile--${game}`).click();
  await page.getByRole('button', { name: 'Нова гра' }).click();
  if (players) await setPlayers(page, players);
  await breathe(page);
}
