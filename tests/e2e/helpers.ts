import { expect, type Page } from '@playwright/test';

/** Tap «Відкрити роль» and read the card; it stays open. Returns {title, note, box}. */
export async function tapAndRead(page: Page): Promise<{ title: string; note: string; box: { width: number; height: number } }> {
  const pad = page.locator('.reveal-pad').first();
  await expect(pad).toBeVisible();
  // The pad sleeps for a moment after each hand-over (aria-disabled); click() waits for it.
  await pad.click();
  const card = page.locator('.role-card:not(.role-card--cover)');
  await expect(card).toBeVisible();
  // textContent, not innerText: the word is split into lines.
  const title = ((await card.locator('.role-card__title').textContent()) ?? '').trim();
  const note = ((await card.locator('.role-card__note').textContent()) ?? '').trim();
  // The laid-out size, not the box on screen: the card is still turning when it is read.
  const box = await card.evaluate((e: HTMLElement) => ({ width: e.offsetWidth, height: e.offsetHeight }));
  await expect(card).toHaveCount(1);
  return { title, note, box };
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

/**
 * A person's pause between two taps on one spot, or after a sheet has closed: anything quicker is taken
 * for a double tap (core/ui/taps.ts, LAYER_GUARD_MS in core/ui/deal.tsx).
 */
export const breathe = (page: Page) => page.waitForTimeout(500);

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
    await expect(page.locator('.course__said')).toContainText(`${i + 1} із ${n}`);
    cards.push(await tapAndRead(page));
    await passOn(page);
  }
  return cards;
}

/** After the last card: the round is open. Call the vote and turn both answers over. */
export async function openAnswers(page: Page): Promise<{ location: string; spies: string }> {
  await page.getByRole('button', { name: 'Голосуємо' }).click();
  await expect(page.locator('.answer--closed')).toHaveCount(2);
  await page.getByRole('button', { name: 'Відкрити, хто шпигун' }).click();
  await page.getByRole('button', { name: 'Відкрити локацію' }).click();
  await expect(page.locator('.answer--closed')).toHaveCount(0);
  // A default name is kept on one line with a no-break space.
  const text = async (sel: string) => ((await page.locator(sel).textContent()) ?? '').replace(/\u00a0/g, ' ').trim();
  return { location: await text('.answer__place'), spies: await text('.answer__names') };
}

/** A button that asks first: tap it, then the dialog's confirm button. */
export async function confirmButton(page: Page, name: RegExp | string, confirm: RegExp | string): Promise<void> {
  await page.getByRole('button', { name }).click();
  await breathe(page);
  await page.getByRole('alertdialog').getByRole('button', { name: confirm }).click();
}
