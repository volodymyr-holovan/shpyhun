/** A room of phones that speak different languages: the words are the admin's, the buttons everybody's own. */
import { expect, test, type Page } from '@playwright/test';
import { startRelay, type FakeRelay } from './relay';
import { device, entry, hangUp, join, look, SLOW } from './rooms';

let relay: FakeRelay;
test.beforeAll(async () => {
  relay = await startRelay();
});
test.afterEach(hangUp);
test.afterAll(async () => {
  await relay.close();
});

test('online: an English admin and Ukrainian guests play Spy with English places', async ({ browser }, info) => {
  test.setTimeout(150_000);
  const use = (info.project as unknown as { use: Record<string, unknown> }).use;
  const english = await device(browser, { ...use, locale: 'en-US' }, relay);
  const a = await english.newPage();
  await a.goto('/');
  await a.locator('.game-tile--spy').click();
  await a.getByRole('button', { name: 'Play on several phones' }).click();
  await a.locator('#online-name').fill('Mara');
  await a.getByRole('button', { name: 'Create a room' }).click();
  const hero = a.locator('.online-code-hero');
  await expect(hero).toHaveText(/^[0-9A-Z]{5}$/, SLOW);
  const code = ((await hero.textContent()) ?? '').trim();
  const guests: Page[] = [];
  for (const name of ['Тарас', 'Оля']) {
    const p = await entry(await device(browser, use, relay), 'spy');
    await join(p, name, code);
    await expect(p.locator('.online-code-hero')).toHaveText(code, SLOW);
    guests.push(p);
  }
  await expect(a.getByText('3 players')).toBeVisible(SLOW);
  await a.getByRole('button', { name: /^Deal/ }).click();

  const seen = [];
  for (const p of guests) seen.push(await look(p));
  await expect(a.locator('.reveal-pad')).toBeEnabled(SLOW);
  await a.locator('.reveal-pad').click();
  const card = a.locator('.role-card:not(.role-card--cover)');
  await expect(card).toBeVisible();
  seen.push((((await card.locator('.role-card__title').textContent()) ?? '')).trim());
  // One of the three is the spy, in the words of their own phone; the others have one place in English.
  const places = seen.filter((w) => !/^(Шпигун(ка)?|Ти шпигун|You.re the spy|Spy)$/i.test(w));
  expect(places, seen.join(' | ')).toHaveLength(2);
  expect(places[0]).toBe(places[1]);
  expect(places[0]).toMatch(/^[A-Za-z’ -]+$/);
});
