/** Alias in an online room (docs/concepts/15-online-all.md §4): the word on one phone, the turn on all of them. */
import { expect, test, type Page } from '@playwright/test';
import { startRelay, type FakeRelay } from './relay';
import { openTable, SLOW, hangUp } from './rooms';
import { breathe } from './helpers';

let relay: FakeRelay;
test.beforeAll(async () => {
  relay = await startRelay();
});
test.afterEach(hangUp);
test.afterAll(async () => {
  await relay.close();
});

const word = (p: Page) => p.locator('.tl-word');
const slips = (p: Page) => p.locator('.slip');

/** The phone that explains now. */
async function explainer(phones: Page[]): Promise<Page> {
  const find = async () => {
    for (const p of phones) if (await p.getByRole('button', { name: 'Почати хід' }).count()) return p;
    return null;
  };
  await expect.poll(async () => (await find()) !== null, SLOW).toBe(true);
  return (await find())!;
}

async function begin(p: Page): Promise<void> {
  const go = p.getByRole('button', { name: 'Почати хід' });
  await expect(go).toHaveClass(/is-armed/);
  await go.click();
  await expect(word(p)).toBeVisible();
}

test('online: teams, a turn on four phones, a phone that comes back, the list, the next team, the end', async ({ browser }, info) => {
  test.setTimeout(240_000);
  const use = (info.project as unknown as { use: Record<string, unknown> }).use;
  const names = ['Олена', 'Тарас', 'Іван', 'Софія'];
  const { phones, code } = await openTable(browser, use, relay, 'tlumach', names);
  const a = phones[0]!;
  // Two and two by themselves; somebody goes over, and there is nobody left to play with.
  for (const p of phones) await expect(p.locator('.crew .people__btn')).toHaveCount(4, SLOW);
  await expect(phones[3]!.locator('.crew').nth(1).locator('.people__btn')).toHaveCount(2);
  const mine = phones[1]!;
  await mine.getByRole('button', { name: /^Ти в команді/ }).click();
  await mine.getByRole('radio').first().click();
  await expect(a.locator('.crew').first().locator('.people__btn')).toHaveCount(3, SLOW);
  await expect(a.getByText('У кожній команді має бути хоча б двоє.')).toBeVisible();
  await mine.getByRole('radio').nth(1).click();
  await mine.getByRole('button', { name: 'Готово' }).click();
  await expect(a.locator('.crew').first().locator('.people__btn')).toHaveCount(2, SLOW);
  // What the admin chooses is read by everybody.
  await a.getByRole('button', { name: /^Пропуск/ }).click();
  await a.getByRole('radio', { name: /^Нічого/ }).click();
  await a.getByRole('button', { name: 'Готово' }).click();
  await expect(mine.getByText('Пропуск нічого не коштує')).toBeVisible(SLOW);
  await breathe(a);
  await a.getByRole('button', { name: 'Поїхали' }).click(SLOW);

  let by = await explainer(phones);
  const rest = () => phones.filter((p) => p !== by);
  await begin(by);
  for (const p of rest()) await expect(p.locator('.tl-listen')).toBeVisible(SLOW);
  const said: string[] = [];
  const answer = async (name: 'Вгадали' | 'Пропуск') => {
    await by.waitForTimeout(500);
    said.push((await word(by).getAttribute('aria-label'))!.replace('Слово: ', ''));
    await by.getByRole('button', { name }).click();
  };
  await answer('Вгадали');
  await answer('Вгадали');
  await answer('Пропуск');
  for (const p of rest()) await expect(slips(p)).toHaveCount(3, SLOW);
  const now = (await word(by).getAttribute('aria-label'))!.replace('Слово: ', '');
  for (const p of rest()) expect((await p.locator('.slip__word').allInnerTexts()).includes(now)).toBe(false);

  // The page of the explainer closes and comes back: the turn waits, covered, with what was said.
  await by.reload();
  await expect(by.getByText(`Кімната ${code}`)).toBeVisible(SLOW);
  await by.getByRole('button', { name: 'Повернутися' }).click();
  await expect(by.getByText('Слово сховане, час стоїть.')).toBeVisible(SLOW);
  for (const p of rest()) await expect(p.getByText('Пауза')).toBeVisible(SLOW);
  const on = by.getByRole('button', { name: 'Продовжити' });
  await expect(on).toHaveClass(/is-armed/, SLOW);
  await on.click();
  expect((await word(by).getAttribute('aria-label'))!).toBe(`Слово: ${now}`);
  await answer('Вгадали');
  for (const p of rest()) await expect(slips(p)).toHaveCount(4, SLOW);
  await by.getByRole('button', { name: 'Пауза' }).click();

  // The admin ends it; the list is on every phone, and a mistake is put right.
  if (by === a) {
    // The admin explains: the rights do not help to skip one's own turn, so let the menu finish it later.
    await a.getByRole('button', { name: /^Меню гри/ }).click();
  } else {
    await a.getByRole('button', { name: /^Меню гри/ }).click();
    await a.getByRole('button', { name: 'Закінчити хід' }).click();
    await breathe(a);
    await a.getByRole('alertdialog').getByRole('button', { name: 'Закінчити хід' }).click();
    for (const p of phones) await expect(p.locator('.tl-review')).toBeVisible(SLOW);
    for (const p of phones) expect(await p.locator('.slip__word').allInnerTexts()).toEqual(said);
    await a.waitForTimeout(800);
    await slips(a).nth(2).click();
    for (const p of phones) await expect(p.locator('.tl-review__total')).toHaveText('+4', SLOW);
    await a.getByRole('button', { name: /^Далі/ }).click();
    const last = by;
    by = await explainer(phones);
    expect(by).not.toBe(last);
    for (const p of phones) await expect(p.locator('.lane__n').first()).toHaveText('4', SLOW);
    // A mate takes the turn over; the button is theirs now.
    const mates = await Promise.all(phones.map((p) => p.getByRole('button', { name: 'Пояснюватиму я' }).count()));
    const mate = phones[mates.indexOf(1)]!;
    await breathe(mate);
    await mate.getByRole('button', { name: 'Пояснюватиму я' }).click();
    await expect(mate.getByRole('button', { name: 'Почати хід' })).toBeVisible(SLOW);
    await expect(by.getByRole('button', { name: 'Почати хід' })).toHaveCount(0, SLOW);
    await a.getByRole('button', { name: /^Меню гри/ }).click();
  }
  await a.getByRole('button', { name: 'Завершити зараз' }).click();
  await breathe(a);
  await a.getByRole('alertdialog').getByRole('button', { name: 'Завершити' }).click();
  for (const p of phones) await expect(p.locator('.tl-end')).toBeVisible(SLOW);
  await breathe(a);
  await a.getByRole('button', { name: 'До кімнати' }).click();
  for (const p of phones) await expect(p.locator('.crew')).toHaveCount(2, SLOW);
});
