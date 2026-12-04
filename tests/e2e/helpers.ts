import { expect, type Page } from '@playwright/test';

/**
 * Press and hold the reveal pad, read the card, release. Returns {title, note}.
 * `persist` (the deal): the card stays after the release until «Передати»; otherwise (the
 * round's «Моя роль») releasing hides it.
 */
export async function holdAndRead(page: Page, holdMs = 750, persist = true): Promise<{ title: string; note: string; box: { width: number; height: number } }> {
  const pad = page.locator('.reveal-pad').first();
  await expect(pad).toBeVisible();
  // The pad ignores presses for a moment after each hand-over (double-tap guard); a person
  // never presses that fast, so wait it out instead of racing it.
  await page.waitForTimeout(500);
  const b = (await pad.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(holdMs);
  const card = page.locator('.role-card:not(.role-card--cover)');
  await expect(card).toBeVisible();
  // textContent, not innerText: the slab is set in uppercase by CSS and split into lines.
  const title = ((await card.locator('.role-card__title').textContent()) ?? '').trim();
  const note = ((await card.locator('.role-card__note').textContent()) ?? '').trim();
  const cb = (await card.boundingBox())!;
  await page.mouse.up();
  await expect(page.locator('.role-card:not(.role-card--cover)')).toHaveCount(persist ? 1 : 0);
  return { title, note, box: { width: Math.round(cb.width), height: Math.round(cb.height) } };
}

/** «Передати»: wait until it arms (it ignores the release of the opening hold), then tap it. */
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
    await expect(page.locator('.deal__count')).toContainText(`${i + 1}/${n}`);
    cards.push(await holdAndRead(page));
    await passOn(page);
  }
  return cards;
}

export async function holdButton(page: Page, name: RegExp | string, ms = 1300): Promise<void> {
  const btn = page.getByRole('button', { name });
  const b = (await btn.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(ms);
  await page.mouse.up();
}
