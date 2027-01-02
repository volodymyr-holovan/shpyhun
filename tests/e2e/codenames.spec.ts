/** «Codenames» on one phone (docs/concepts/20-codenames.md §2) and in a room (§4). */
import { expect, test, type Page } from '@playwright/test';
import { breathe } from './helpers';
import { startRelay, type FakeRelay } from './relay';
import { hangUp, openTable, SLOW } from './rooms';
import { covered, openGame, pass, press, stored, text, uncover } from './turns';

test.use({ serviceWorkers: 'block' });

type Stored = { phase: string; turn: 0 | 1; first: 0 | 1; cards: { text: string; owner: number; open: boolean }[] };
const game = (p: Page) => stored<Stored>(p, 'codenames:game');
const closed = (g: Stored, owner: number) => g.cards.filter((c) => c.owner === owner && !c.open).map((c) => c.text);
const NAMES = ['Сині', 'Червоні'] as const;
const OF = ['синіх', 'червоних'] as const;

/** Points at a word and opens it. */
async function openWord(page: Page, word: string): Promise<void> {
  await page.getByRole('button', { name: word, exact: true }).click();
  await page.getByRole('button', { name: `Відкрити «${word}»` }).click();
}

test('two turns: the key under a cover, the words one by one, the other captain', async ({ page }) => {
  test.setTimeout(60_000);
  await openGame(page, 'codenames');
  await press(page, 'Почати');
  await covered(page);
  let g = (await game(page))!;
  expect(g.cards).toHaveLength(25);
  await expect(page.getByText(`Капітан ${OF[g.turn]}`)).toBeVisible();
  expect(await text(page)).not.toContain(g.cards[0]!.text);
  await uncover(page);
  // The key says whose every word is.
  const mine = closed(g, g.turn);
  expect(mine).toHaveLength(9);
  await expect(page.getByRole('img', { name: new RegExp(`, ${OF[g.turn]}$`) })).toHaveCount(9);
  await page.getByRole('button', { name: 'Більше: На скільки слів' }).click();
  await expect(page.locator('.pass')).toContainText('підказка на 3 слова');
  await pass(page);

  // The team sees words without colours.
  await expect(page.getByText('Підказка на 3 слова')).toBeVisible();
  await expect(page.locator('.cn-card.is-blue, .cn-card.is-red, .cn-card.is-black')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Торкніться слова' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Досить' })).toBeDisabled();
  await openWord(page, mine[0]!);
  await expect(page.getByText('ще 3 спроби')).toBeVisible();
  // A look at the key again: a cover first.
  await page.getByRole('button', { name: 'Меню гри' }).click();
  await page.getByRole('button', { name: 'Показати ключ ще раз' }).click();
  await covered(page);
  await uncover(page);
  // Over an open key the strip is only to be read.
  await page.locator('.band .course').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await press(page, 'Сховати ключ');
  await expect(page.getByText('ключ ще раз: 1')).toBeVisible();
  const nobody = closed(g, 2)[0]!;
  await openWord(page, nobody);
  await expect(page.getByText(`«${nobody}»: нічиє`)).toBeVisible();
  // Still the same after a reload.
  await page.waitForTimeout(600);
  await page.reload();
  await page.locator('.game-tile--codenames').click();
  await page.getByRole('button', { name: 'Продовжити' }).click();
  await expect(page.getByText(`«${nobody}»: нічиє`)).toBeVisible();
  await press(page, `Далі капітан ${OF[g.turn === 0 ? 1 : 0]}`);
  await covered(page);
  g = (await game(page))!;
  await uncover(page);
  await pass(page);

  // The black word ends it at once.
  await openWord(page, closed(g, 3)[0]!);
  await expect(page.getByRole('heading', { name: `Виграли ${NAMES[g.turn === 0 ? 1 : 0]!.toLowerCase()}` })).toBeVisible();
  await expect(page.getByText(`${NAMES[g.turn]} відкрили чорне слово.`)).toBeVisible();
  await press(page, 'Ще раз');
  await covered(page);
  const next = (await game(page))!;
  expect(next.first).toBe(g.first === 0 ? 1 : 0);
  expect(next.cards.some((c) => g.cards.some((b) => b.text === c.text))).toBe(false);
});

test('the key goes under its cover when the app is left, and new words are asked about', async ({ page }) => {
  await openGame(page, 'codenames');
  await page.getByRole('button', { name: /^На хід/ }).click();
  await page.getByRole('radio', { name: '1:00' }).click();
  await page.getByRole('button', { name: 'Готово' }).click();
  await breathe(page);
  await press(page, 'Почати');
  await uncover(page);
  await expect(page.getByRole('timer')).toHaveText(/0:5\d/);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await covered(page);
  const was = (await game(page))!.cards[0]!.text;
  await page.getByRole('button', { name: 'Меню гри' }).click();
  await page.getByRole('button', { name: 'Нові слова' }).click();
  await breathe(page);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Скасувати' }).click();
  expect((await game(page))!.cards[0]!.text).toBe(was);
  await breathe(page);
  await page.getByRole('button', { name: 'Меню гри' }).click();
  await page.getByRole('button', { name: 'Нові слова' }).click();
  await breathe(page);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Нові слова' }).click();
  await covered(page);
  await expect.poll(async () => (await game(page))!.cards.some((c) => c.text === was)).toBe(false);
});

test.describe('a room', () => {
  let relay: FakeRelay;
  test.beforeAll(async () => {
    relay = await startRelay();
  });
  test.afterEach(hangUp);
  test.afterAll(() => relay.close());

  test('two captains with their keys, teams that open words together', async ({ browser }, info) => {
    test.setTimeout(240_000);
    const { phones } = await openTable(browser, (info.project as unknown as { use: Record<string, unknown> }).use, relay, 'codenames', ['Олена', 'Тарас', 'Іван', 'Софія', 'Юрко']);
    const [a, b, c, d, e] = phones as [Page, Page, Page, Page, Page];
    // Sorted as they came: Olena, Ivan and Yurko are blue. Yurko would rather lead.
    await e.getByRole('button', { name: /^Юрко/ }).click();
    await e.getByRole('button', { name: 'Бути капітаном' }).click();
    await expect(a.locator('.crew').first().getByRole('button', { name: /^Юрко.*капітан/ })).toBeVisible(SLOW);
    await press(a, 'Почати', SLOW);
    for (const p of phones) await expect(p.locator('.cn-score')).toBeVisible(SLOW);
    // Nobody has to ask which team they are in: the phone wears its colour, and says it with the captain's name.
    for (const [p, side, captain] of [[a, 'blue', 'синіх, капітан Юрко'], [c, 'blue', 'синіх, капітан Юрко'], [d, 'red', 'червоних, капітан Тарас']] as const) {
      await expect(p.locator(`html.cn-for-${side}`)).toHaveCount(1);
      await expect(p.locator('.cn-say')).toHaveText(`Ти за ${captain}`);
      await expect(p.locator('.online__wait')).toContainText(side === 'blue' ? 'Ти за синіх' : 'Ти за червоних');
    }
    const blue = (await a.locator('.cn-team--blue.is-on').count()) > 0;
    const [captain, one, two, theirs, theirCaptain] = blue ? [e, a, c, d, b] : [b, d, d, a, e];
    await uncover(captain);
    await uncover(theirCaptain);
    // Both see one key, the teams see none.
    const key = (p: Page, of: string) => p.getByRole('img', { name: new RegExp(`, ${of}$`) }).allInnerTexts();
    const mine = await key(captain, blue ? 'синіх' : 'червоних');
    expect(mine).toHaveLength(9);
    expect((await key(theirCaptain, blue ? 'синіх' : 'червоних')).sort()).toEqual([...mine].sort());
    await expect(one.locator('.is-blue, .is-red, .is-black')).toHaveCount(0);
    await expect(theirCaptain.getByRole('button', { name: 'Дати підказку' })).toHaveCount(0);

    await press(captain, 'Дати підказку');
    // A word of the board is no clue.
    await captain.getByRole('textbox', { name: 'Одне слово' }).fill(mine[0]!);
    await expect(captain.getByText('Це слово лежить на дошці.')).toBeVisible();
    await captain.getByRole('textbox', { name: 'Одне слово' }).fill('щось спільне');
    await captain.getByRole('button', { name: 'щось спільне, 2' }).click();
    for (const p of phones) await expect(p.getByText('щось спільне, 2').first()).toBeVisible(SLOW);
    await expect(theirs.getByRole('button', { name: 'Торкніться слова' })).toHaveCount(0);

    // One points, the other sees it and opens.
    await one.getByRole('button', { name: mine[0]!, exact: true }).click();
    if (blue) await expect(two.getByRole('button', { name: `${mine[0]}. Показують: Олена` })).toBeVisible(SLOW);
    await expect(captain.getByRole('img', { name: new RegExp(`^${mine[0]}, .*Показують`) })).toBeVisible(SLOW);
    if (blue) {
      await two.getByRole('button', { name: new RegExp(`^${mine[0]}`) }).click();
      await two.getByRole('button', { name: `Відкрити «${mine[0]}»` }).click();
    } else await one.getByRole('button', { name: `Відкрити «${mine[0]}»` }).click();
    for (const p of [a, d, two]) await expect(p.getByRole('img', { name: `${mine[0]}, ${blue ? 'синіх' : 'червоних'}` })).toBeVisible(SLOW);
    await press(one, 'Досить', SLOW);
    await expect(theirCaptain.getByRole('button', { name: 'Дати підказку' })).toBeVisible(SLOW);
    await expect(one.locator('.online__wait')).toContainText('Капітан суперників думає', SLOW);
    await expect(theirs.locator('.online__wait')).toContainText('Твій капітан думає', SLOW);
    await expect(one.locator('.cn-score__turn')).toContainText('Хід суперників');
    await expect(theirs.locator('.cn-score__turn')).toContainText('Ваш хід');

    // A phone that comes back finds the game, and the key under its cover.
    await captain.waitForTimeout(600);
    await captain.reload();
    await captain.getByRole('button', { name: 'Повернутися' }).click();
    await covered(captain);

    // The other captain names nothing, the team opens the black word.
    const black = await theirCaptain.getByRole('img', { name: /, чорне$/ }).innerText();
    await press(theirCaptain, 'Дати підказку');
    await theirCaptain.getByRole('textbox', { name: 'Одне слово' }).fill('темрява');
    await theirCaptain.getByRole('button', { name: 'темрява, 2' }).click();
    await expect(theirs.getByRole('button', { name: 'Торкніться слова' })).toBeVisible(SLOW);
    await openWord(theirs, black);
    for (const p of phones) await expect(p.getByRole('heading', { name: blue ? 'Виграли сині' : 'Виграли червоні' })).toBeVisible(SLOW);
    // Next: the other team begins, with other captains.
    await press(a, 'Ще раз', SLOW);
    for (const p of phones) await expect(p.locator(blue ? '.cn-team--red.is-on' : '.cn-team--blue.is-on')).toBeVisible(SLOW);
    await covered(d);
  });
});
