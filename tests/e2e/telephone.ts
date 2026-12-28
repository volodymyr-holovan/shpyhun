/** What a player of «Зіпсований телефон» does, on one phone and in a room. */
import { expect, type Page } from '@playwright/test';

export const strokes = (p: Page) => p.locator('.paper path.line[pathLength]');
export const covered = (p: Page) => expect(p.locator('.role-card--cover')).toBeVisible();

/** Takes the cover off the work. */
export async function openWork(page: Page): Promise<void> {
  await expect(page.locator('.reveal-pad')).toBeEnabled();
  await page.locator('.reveal-pad').click();
  await expect(page.locator('.tel__stage')).toBeVisible();
  await page.waitForTimeout(700); // the sheet sleeps after the opening tap
}

/** One stroke down the sheet, at a share of its width. */
export async function scrawl(page: Page, x: number): Promise<void> {
  const b = (await page.locator('.paper--live > svg .paper__area').boundingBox())!;
  await page.mouse.move(b.x + b.width * x, b.y + b.height * 0.15);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * (x + 0.08), b.y + b.height * 0.4, { steps: 4 });
  await page.mouse.move(b.x + b.width * x, b.y + b.height * 0.7, { steps: 4 });
  await page.mouse.up();
}
