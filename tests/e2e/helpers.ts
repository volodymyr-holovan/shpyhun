import { expect, type Page } from '@playwright/test';

/**
 * Tap «Відкрити роль» and read the card. Returns {title, note, box}.
 * `persist` (the deal): the card stays until «Передати»; otherwise (the round's «Моя роль»)
 * a second tap hides it.
 */
export async function tapAndRead(page: Page, persist = true): Promise<{ title: string; note: string; box: { width: number; height: number } }> {
  const pad = page.locator('.reveal-pad').first();
  await expect(pad).toBeVisible();
  // The pad ignores input for a moment after each hand-over (double-tap guard); a person
  // never taps that fast, so wait it out instead of racing it.
  await page.waitForTimeout(500);
  await pad.click();
  const card = page.locator('.role-card:not(.role-card--cover)');
  await expect(card).toBeVisible();
  // textContent, not innerText: the slab is set in uppercase by CSS and split into lines.
  const title = ((await card.locator('.role-card__title').textContent()) ?? '').trim();
  const note = ((await card.locator('.role-card__note').textContent()) ?? '').trim();
  const cb = (await card.boundingBox())!;
  if (!persist) await page.locator('.reveal-pad').first().click();
  await expect(page.locator('.role-card:not(.role-card--cover)')).toHaveCount(persist ? 1 : 0);
  return { title, note, box: { width: Math.round(cb.width), height: Math.round(cb.height) } };
}

/** A swipe across the pad: moves too far to be a tap, so it must reveal nothing. */
export async function swipeOver(page: Page, selector = '.reveal-pad'): Promise<void> {
  const b = (await page.locator(selector).first().boundingBox())!;
  await page.mouse.move(b.x + 10, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width - 10, b.y + b.height / 2, { steps: 6 });
  await page.mouse.up();
}

/** «Передати»: wait until it arms (it ignores the opening tap), then tap it. */
export async function passOn(page: Page): Promise<void> {
  const pass = page.locator('.pass');
  await expect(pass).toHaveClass(/is-armed/);
  await pass.click();
  await expect(page.locator('.role-card:not(.role-card--cover)')).toHaveCount(0);
}

export async function clearStorage(page: Page): Promise<void> {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await openSpy(page);
}

/** From the game menu (the start screen) into Spy's home. */
export async function openSpy(page: Page): Promise<void> {
  await page.locator('.game-tile--spy').click();
  await expect(page.locator('.screen--home')).toBeVisible();
}

/** Set the player count on the setup screen via the stepper. */
export async function setPlayers(page: Page, n: number): Promise<void> {
  const value = page.locator('.stepper').first().locator('.stepper__value');
  for (let guard = 0; guard < 200; guard++) {
    const cur = Number((await value.innerText()).trim());
    if (cur === n) return;
    await page.getByRole('button', { name: cur < n ? 'Більше: гравці' : 'Менше: гравці' }).click();
  }
  throw new Error('could not set player count');
}

/** Deal every card; returns all cards in seating order. */
export async function dealAll(page: Page, n: number) {
  const cards = [];
  for (let i = 0; i < n; i++) {
    await expect(page.locator('.deal__count')).toContainText(`${i + 1} з ${n}`);
    cards.push(await tapAndRead(page));
    await passOn(page);
  }
  return cards;
}

/** A button that asks first: tap it, then the dialog's confirm button. */
export async function confirmButton(page: Page, name: RegExp | string, confirm: RegExp | string): Promise<void> {
  await page.getByRole('button', { name }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: confirm }).click();
}
