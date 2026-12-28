/** «Схоже слово» in an online room (docs/concepts/15-online-all.md §2): nobody is told who the spy is, and the word opens after the names. */
import { test, expect } from '@playwright/test';
import { startRelay, type FakeRelay } from './relay';
import { look, openTable, SLOW, hangUp } from './rooms';
import { breathe } from './helpers';

let relay: FakeRelay;
test.beforeAll(async () => {
  relay = await startRelay();
});
test.afterEach(hangUp);
test.afterAll(async () => {
  await relay.close();
});

test('online: a similar word for the spy, who learns it only at the end', async ({ browser }, info) => {
  test.setTimeout(180_000);
  const use = (info.project as unknown as { use: Record<string, unknown> }).use;
  const names = ['Олена', 'Тарас', 'Іван'];
  const { phones } = await openTable(browser, use, relay, 'spy', names);
  const a = phones[0]!;
  await a.locator('.says').getByRole('button', { name: /асоціаці/i }).click();
  await a.getByRole('radio', { name: /Схоже слово/ }).click();
  await breathe(a);
  await a.locator('.sheet__foot button').click();
  for (const p of phones) await expect(p.locator('.says')).toContainText('схоже слово', SLOW);
  await breathe(a);
  await a.getByRole('button', { name: 'Роздати слова' }).click();
  const cards = await Promise.all(phones.map(look));
  expect(new Set(cards).size).toBe(2);
  expect(cards).not.toContain('Шпигун');
  const spy = cards.findIndex((c) => cards.filter((x) => x === c).length === 1);
  for (const p of phones) {
    await expect(p.getByRole('button', { name: 'Моє слово' })).toBeVisible(SLOW);
    await expect(p.getByRole('button', { name: 'Локації' })).toHaveCount(0);
  }
  await breathe(a);
  await a.getByRole('button', { name: 'Голосуємо' }).click();
  for (const [i, p] of phones.entries()) await p.locator('.online-vote .pick', { hasText: i === spy ? names[(i + 1) % 3]! : names[spy]! }).click(SLOW);
  await a.getByRole('button', { name: 'Відкрити відповіді' }).click(SLOW);
  for (const p of phones) {
    await expect(p.getByText('Шпигуне, яке слово в решти?')).toBeVisible(SLOW);
    await expect(p.locator('.answer__names')).toHaveText(names[spy]!);
    await expect(p.locator('.answer__place')).toHaveCount(0);
  }
  await a.getByRole('button', { name: 'Відкрити слово решти' }).click();
  for (const p of phones) {
    await expect(p.locator('.answer__place')).toHaveText(cards[(spy + 1) % 3]!, SLOW);
    await expect(p.getByText(`зі словом «${cards[spy]}»`)).toBeVisible();
  }
  await expect(a.getByRole('button', { name: 'Ще раунд' })).toBeVisible();
});
