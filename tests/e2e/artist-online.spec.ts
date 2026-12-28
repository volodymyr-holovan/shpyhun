/** «Зайвий художник» in an online room (docs/concepts/15-online-all.md §3): one sheet on every phone, a line each. */
import { expect, test, type Page } from '@playwright/test';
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

const lines = (p: Page) => p.locator('.paper__lines path');
const done = (p: Page) => p.locator('.pass');

async function stroke(page: Page, x: number): Promise<void> {
  const b = (await page.locator('.paper__area').boundingBox())!;
  await page.mouse.move(b.x + b.width * x, b.y + b.height * 0.2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * (x + 0.06), b.y + b.height * 0.5, { steps: 4 });
  await page.mouse.move(b.x + b.width * x, b.y + b.height * 0.75, { steps: 4 });
  await page.mouse.up();
}

/** Whoever has the turn draws; every phone gets the line. */
async function turn(phones: Page[], k: number): Promise<void> {
  const live = async () => {
    for (const p of phones) if (await p.locator('.paper--live').count()) return p;
    return null;
  };
  await expect.poll(async () => (await live()) !== null, SLOW).toBe(true);
  const p = (await live())!;
  await expect(p.getByText('Твоя черга')).toBeVisible();
  await stroke(p, 0.06 + k * 0.1);
  await expect(done(p)).toHaveClass(/is-armed/);
  await done(p).click();
  // The own sheet does not wait for the room.
  await expect(p.locator('.paper--live')).toHaveCount(0, { timeout: 1500 });
  await expect(lines(p)).toHaveCount(k + 1, { timeout: 1500 });
  for (const x of phones) await expect(lines(x)).toHaveCount(k + 1, SLOW);
}

test('online: the cards, a line each, a phone that comes back, the vote, both answers, another round', async ({ browser }, info) => {
  test.setTimeout(240_000);
  const use = (info.project as unknown as { use: Record<string, unknown> }).use;
  const names = ['Олена', 'Тарас', 'Іван'];
  const { phones, code } = await openTable(browser, use, relay, 'artist', names);
  const a = phones[0]!;
  await breathe(a);
  await a.getByRole('button', { name: 'Роздати картки' }).click();
  const cards = await Promise.all(phones.map(look));
  expect(cards.filter((c) => c === 'Зайвий')).toHaveLength(1);
  const odd = cards.indexOf('Зайвий');
  const word = cards[(odd + 1) % 3]!;
  expect(cards[(odd + 2) % 3]).toBe(word);

  for (let k = 0; k < 4; k++) await turn(phones, k);
  // The odd one's page closes in the middle of the drawing and comes back to the same sheet; the word is never on it.
  const gone = phones[odd]!;
  await gone.reload();
  await expect(gone.getByText(`Кімната ${code}`)).toBeVisible(SLOW);
  await gone.getByRole('button', { name: 'Повернутися' }).click();
  await expect(lines(gone)).toHaveCount(4, SLOW);
  expect(await gone.locator('body').innerText()).not.toContain(word);
  for (let k = 4; k < 9; k++) await turn(phones, k);

  // Everybody is asked at once; a tap on a name only shows whose lines they are.
  for (const p of phones) await expect(p.getByText('Хто тут зайвий?')).toBeVisible(SLOW);
  await breathe(a);
  await a.getByRole('button', { name: 'Голосуємо' }).click(SLOW);
  for (const [i, p] of phones.entries()) {
    const who = i === odd ? names[(i + 1) % 3]! : names[odd]!;
    await expect(p.getByText('Голосуй: хто зайвий?')).toBeVisible(SLOW);
    await p.locator('.art-slip', { hasText: who }).click();
    await expect(p.locator('.paper__lines .is-faded')).toHaveCount(6);
    await breathe(p);
    await p.getByRole('button', { name: `Голосую: ${who}` }).click();
  }
  for (const p of phones) await expect(p.getByText(`Найбільше голосів: ${names[odd]}`)).toBeVisible(SLOW);
  await breathe(a);
  await a.getByRole('button', { name: 'Відкрити, хто зайвий' }).click(SLOW);
  for (const p of phones) {
    await expect(p.locator('.answer__names')).toHaveText(names[odd]!, SLOW);
    await expect(p.locator('.answer__place')).toHaveCount(0);
  }
  await breathe(a);
  await a.getByRole('button', { name: 'Відкрити слово' }).click(SLOW);
  for (const p of phones) await expect(p.locator('.answer__place')).toHaveText(word, SLOW);
  await breathe(a);
  await a.getByRole('button', { name: 'Ще раунд' }).click(SLOW);
  for (const p of phones) await expect(p.locator('.role-card--cover')).toBeVisible(SLOW);
});
