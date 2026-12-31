/**
 * A full online «Шпигун» round on four phones (browser contexts) over a local fake relay:
 * create, join, deal, look at the own card, round, a player cut off and back, vote, results,
 * the spy's guess, the reveal, a late joiner waiting, and the next round.
 */
import { test, expect, type Browser, type Page } from '@playwright/test';
import { redirectRelays, startRelay, type FakeRelay } from './relay';
import { breathe, openSpy } from './helpers';
import { hangUp } from './rooms';

let relay: FakeRelay;
test.beforeAll(async () => {
  relay = await startRelay();
});
test.afterEach(hangUp);
test.afterAll(async () => {
  await relay.close();
});

const SLOW = { timeout: 30_000 };

async function phone(browser: Browser, project: { use: Record<string, unknown> }): Promise<Page> {
  // The production CSP lists only the public relays; the test points the sockets at the local fake.
  const context = await browser.newContext({ ...project.use, bypassCSP: true, serviceWorkers: 'block' });
  await redirectRelays(context, relay.port);
  const page = await context.newPage();
  await page.goto('/');
  await openSpy(page);
  await page.getByRole('button', { name: 'Грати з різних пристроїв' }).click();
  await expect(page.locator('#online-code')).toBeVisible();
  return page;
}

async function setName(page: Page, name: string): Promise<void> {
  await page.locator('#online-name').fill(name);
}

/** Look at the own card once: open it, read it, «Сховати». */
async function look(page: Page): Promise<string> {
  await expect(page.locator('.reveal-pad')).toBeEnabled(); // awake: past the opening guard
  // A touchscreen tap, in one step in the page: the click arrives after the card has opened and goes
  // to whatever is under the finger then («Сховати» sits where the pad was). It must not hide it.
  await page.evaluate(async () => {
    const pad = document.querySelector<HTMLElement>('.reveal-pad')!;
    const r = pad.getBoundingClientRect();
    const x = r.x + r.width / 2;
    const y = r.y + r.height / 2;
    const at = { bubbles: true, isPrimary: true, button: 0, pointerId: 11, pointerType: 'touch', clientX: x, clientY: y };
    pad.dispatchEvent(new PointerEvent('pointerdown', at));
    pad.dispatchEvent(new PointerEvent('pointerup', at));
    await new Promise((ok) => requestAnimationFrame(() => ok(null)));
    (document.elementFromPoint(x, y) as HTMLElement | null)?.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1, clientX: x, clientY: y }));
  });
  await page.waitForTimeout(300);
  const title = page.locator('.role-card:not(.role-card--cover) .role-card__title');
  await expect(title).toBeVisible();
  const text = ((await title.textContent()) ?? '').trim();
  const hide = page.getByRole('button', { name: 'Сховати' });
  await expect(hide).toHaveClass(/is-armed/);
  await hide.click();
  await expect(page.locator('.role-card:not(.role-card--cover)')).toHaveCount(0);
  return text;
}

test('online: create, join, deal, vote, guess, reveal, next round', async ({ browser }, info) => {
  test.setTimeout(240_000);
  const project = info.project as unknown as { use: Record<string, unknown> };
  const names = ['Олена', 'Тарас', 'Іван'];

  // The admin creates the room.
  const a = await phone(browser, project);
  await setName(a, names[0]!);
  await a.getByRole('button', { name: 'Створити кімнату' }).click();
  const hero = a.locator('.online-code-hero');
  await expect(hero).toHaveText(/^(?=.*[A-Z])[0-9A-Z]{5}$/, SLOW);
  const code = ((await hero.textContent()) ?? '').trim();

  // Two players join: one types the code on a Ukrainian keyboard, one pastes a whole share text.
  const b = await phone(browser, project);
  await setName(b, names[1]!);
  await b.locator('#online-code').pressSequentially(code.toLowerCase().replace(/[a-z]/g, (l) => 'авсекмртх'['abcekmptx'.indexOf(l)]!));
  await expect(b.locator('#online-code')).toHaveValue(code);
  await b.locator('#online-code').press('Enter');
  const c = await phone(browser, project);
  await setName(c, names[2]!);
  await c.locator('#online-code').fill(`Код кімнати «Шпигуна»: ${code}`);
  await expect(c.locator('#online-code')).toHaveValue(code);
  await c.getByRole('button', { name: 'Приєднатися' }).click();
  for (const p of [b, c]) await expect(p.locator('.online-code-hero')).toHaveText(code, SLOW);
  await expect(a.locator('.people__row')).toHaveCount(3, SLOW);
  for (const n of names) await expect(a.locator('.people__row', { hasText: n })).toBeVisible(SLOW);
  // Only the admin may deal.
  await expect(b.getByRole('button', { name: /Роздати/ })).toHaveCount(0);

  // Deal: each phone looks at its own card; no pass button anywhere.
  await a.getByRole('button', { name: /Роздати/ }).click();
  const phones = [a, b, c];
  const cards: string[] = [];
  for (const [i, p] of phones.entries()) {
    await expect(p.locator('.reveal-pad')).toBeVisible(SLOW);
    await expect(p.locator('.pass')).toHaveCount(0);
    cards.push(await look(p));
    // Who has looked is public while the others still look.
    if (i < phones.length - 1) await expect(a.getByText(`Роль подивилися ${i + 1} із 3`)).toBeVisible(SLOW);
  }
  const spyIdx = cards.findIndex((x) => x === 'Шпигун');
  expect(spyIdx).toBeGreaterThanOrEqual(0);
  expect(cards.filter((x) => x === 'Шпигун')).toHaveLength(1);
  const civ = cards.filter((x) => x !== 'Шпигун');
  expect(new Set(civ).size).toBe(1);

  // Everyone has looked: the round starts by itself.
  for (const p of phones) await expect(p.getByRole('button', { name: 'Моя роль' })).toBeVisible(SLOW);

  // A late joiner waits for the next round.
  const d = await phone(browser, project);
  await setName(d, 'Марія');
  await d.locator('#online-code').fill(code);
  await d.getByRole('button', { name: 'Приєднатися' }).click();
  await expect(d.getByText('У наступному ти теж граєш.')).toBeVisible(SLOW);

  // One phone loses the network for a few seconds (a dead connection, as in a lift) and comes back.
  const cId = await c.evaluate(() => (window as unknown as { __clientId: string }).__clientId);
  relay.mute(cId, true);
  await c.waitForTimeout(6_000);
  relay.mute(cId, false);

  // Vote: everyone but the spy votes for the spy; the spy votes for someone else.
  await a.getByRole('button', { name: 'Голосуємо' }).click();
  for (const [i, p] of phones.entries()) {
    await expect(p.getByText('Хто шпигун?')).toBeVisible(SLOW);
    const target = i === spyIdx ? names[(i + 1) % 3]! : names[spyIdx]!;
    await p.locator('.online-vote .pick', { hasText: target }).click();
    // The last ballot closes the vote at once; the others stay changeable and marked.
    if (i < phones.length - 1) await expect(p.locator('.online-vote .pick.is-on', { hasText: target })).toBeVisible(SLOW);
  }
  // Everyone voted: the vote closes by itself and the tally shows the spy first.
  for (const p of phones) await expect(p.locator('.votes li').first()).toContainText(names[spyIdx]!, SLOW);

  // The spy names the location from its own card.
  const spy = phones[spyIdx]!;
  await spy.getByRole('button', { name: 'Моя роль' }).click();
  await spy.waitForTimeout(400);
  await spy.locator('.layer .reveal-pad').click();
  // That second look is public on every other phone.
  await expect(phones[(spyIdx + 1) % 3]!.getByText(`Перевіряли роль: ${names[spyIdx]}`)).toBeVisible(SLOW);
  await spy.getByRole('button', { name: 'Я знаю локацію' }).click();
  // The whole word: «Театр» is also a part of «Кінотеатр».
  await spy.locator('.sheet .pick', { hasText: new RegExp(`^\\s*${civ[0]!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`) }).click();
  await spy.locator('.sheet__foot').getByRole('button', { name: /Назвати/ }).click();
  await breathe(spy);
  await spy.getByRole('alertdialog').getByRole('button', { name: 'Назвати' }).click();

  // The reveal on every phone: the location, the spy and the guess.
  for (const p of phones) {
    await expect(p.locator('.answer__place')).toHaveText(civ[0]!, SLOW);
    await expect(p.locator('.answer__names')).toHaveText(names[spyIdx]!);
    await expect(p.getByText(`${names[spyIdx]}: «${civ[0]}». Вгадано!`)).toBeVisible(SLOW);
  }
  // Next round: the late joiner is dealt in.
  await a.getByRole('button', { name: 'Ще раунд' }).click();
  for (const p of [...phones, d]) await expect(p.locator('.reveal-pad')).toBeVisible(SLOW);

  // And back to the room, where the admin can change the game before the next deal.
  for (const p of [...phones, d]) await look(p);
  await a.getByRole('button', { name: 'Голосуємо' }).click(SLOW);
  await a.getByRole('button', { name: 'Порахувати голоси' }).click();
  await breathe(a);
  await a.getByRole('alertdialog').getByRole('button', { name: 'Порахувати голоси' }).click();
  await a.getByRole('button', { name: 'Відкрити відповіді' }).click(SLOW);
  await a.getByRole('button', { name: 'До кімнати' }).click(SLOW);
  for (const p of [...phones, d]) await expect(p.locator('.online-code-hero')).toHaveText(code, SLOW);
  await a.getByRole('button', { name: /^Називаємо/ }).click();
  await a.locator('.sheet').getByRole('radio', { name: /запитання/i }).click();
  await a.locator('.sheet').getByRole('button', { name: 'Готово' }).click();
  await expect(b.getByText(/^Ставимо/)).toBeVisible(SLOW);

  for (const p of [a, b, c, d]) await p.context().close();
});

/**
 * Known issue in the transport (reported, src/core/net is not this suite's to change): when a phone
 * loses every relay for a few seconds (real offline: new sockets fail), it swaps to three other
 * relays and never comes back to the room's, so it stops hearing the room.
 */
test('a phone fully offline for a few seconds comes back to the room', async ({ browser }, info) => {
  test.setTimeout(120_000);
  const project = info.project as unknown as { use: Record<string, unknown> };
  const a = await phone(browser, project);
  await a.getByRole('button', { name: 'Створити кімнату' }).click();
  const code = ((await a.locator('.online-code-hero').textContent({ timeout: 30_000 })) ?? '').trim();
  const b = await phone(browser, project);
  await b.locator('#online-code').fill(code);
  await b.getByRole('button', { name: 'Приєднатися' }).click();
  await expect(b.locator('.online-code-hero')).toHaveText(code, SLOW);
  // In the room, not still searching (the code also shows while searching).
  await expect(b.locator('.people__row')).toHaveCount(2, SLOW);
  await b.evaluate(() => (window as unknown as { __netOffline: (on: boolean) => void }).__netOffline(true));
  await b.waitForTimeout(6_000);
  await b.evaluate(() => (window as unknown as { __netOffline: (on: boolean) => void }).__netOffline(false));
  const c = await phone(browser, project);
  await c.locator('#online-code').fill(code);
  await c.getByRole('button', { name: 'Приєднатися' }).click();
  await expect(b.locator('.people__row')).toHaveCount(3, { timeout: 60_000 });
});
