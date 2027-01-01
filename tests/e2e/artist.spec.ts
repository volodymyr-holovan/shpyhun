/** «Зайвий художник» on one phone (docs/concepts/13-artist.md): the deal, a line each, the talk, the answers. */
import { expect, test, type Page } from '@playwright/test';
import { breathe, dealAll, passOn, setPlayers, tapAndRead } from './helpers';

test.use({ serviceWorkers: 'block' });

const KEY = 'shpyhun.v1.artist:';
type Stored = { phase: string; players: string[]; odd: number[]; word: string; theme: string; first: number; lines: number[][]; checks: number[] };
const stored = (p: Page): Promise<Stored | null> => p.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), `${KEY}game`);
/** The line under the finger, and those that are on the sheet for good. */
const draft = (p: Page) => p.locator('.paper > path.line');
const lines = (p: Page) => p.locator('.paper__lines path');
const pass = (p: Page) => p.locator('.pass');
const erase = (p: Page) => p.getByRole('button', { name: 'Стерти' });
const menu = async (p: Page, item: string) => {
  await p.getByRole('button', { name: 'Меню гри' }).click();
  await p.locator('.sheet').getByRole('button', { name: item }).click();
};

async function open(page: Page): Promise<void> {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('.game-tile--artist').click();
  await expect(page.locator('.screen--artist-home')).toBeVisible();
}

/** From the start screen to the first turn; returns what was dealt. */
async function start(page: Page, n = 3) {
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await setPlayers(page, n);
  await breathe(page);
  await page.getByRole('button', { name: 'Роздати картки' }).click();
  const cards = await dealAll(page, n);
  await expect(page.locator('.paper--live')).toBeVisible();
  await page.waitForTimeout(550); // the sheet sleeps after a hand-over
  return cards;
}

/** One line, from and to shares of the sheet. */
async function draw(page: Page, from: [number, number], to: [number, number], up = true): Promise<void> {
  const b = (await page.locator('.paper__area').boundingBox())!;
  const at = ([x, y]: [number, number]): [number, number] => [b.x + b.width * x, b.y + b.height * y];
  await page.mouse.move(...at(from));
  await page.mouse.down();
  await page.mouse.move(...at([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + 0.08]), { steps: 4 });
  await page.mouse.move(...at(to), { steps: 4 });
  if (up) await page.mouse.up();
}

/** A turn: a line, and the phone goes on. */
async function turn(page: Page, k: number): Promise<void> {
  await draw(page, [0.1 + (k % 9) * 0.09, 0.15], [0.1 + (k % 9) * 0.09, 0.75]);
  await expect(pass(page)).toHaveClass(/is-armed/);
  await pass(page).click();
  await page.waitForTimeout(550);
}

test('a whole game: the deal, nine lines, the talk, both answers, another round', async ({ page }) => {
  await open(page);
  const cards = await start(page, 3);
  // Everybody but one has the same word; the theme and the shape of the card are the same for all.
  const odd = cards.filter((c) => c.title === 'Зайвий');
  const words = new Set(cards.filter((c) => c.title !== 'Зайвий').map((c) => c.title));
  expect(odd).toHaveLength(1);
  expect(words.size).toBe(1);
  expect(new Set(cards.map((c) => c.note)).size).toBe(1);
  expect(new Set(cards.map((c) => JSON.stringify(c.box))).size).toBe(1);
  const g = (await stored(page))!;

  // Before the first line nothing can be passed, and the subject is not on the page.
  await expect(page.getByText('Одна лінія, не відриваючи пальця')).toBeVisible();
  await expect(pass(page)).not.toHaveClass(/is-armed/);
  await expect(page.locator('.course__said')).toContainText(`${g.theme}. Лінія 1 із 9`);
  expect(await page.locator('body').innerText()).not.toContain(g.word);
  await expect(page.locator('.art__name')).toHaveText(g.players[g.first]!.replace(' ', '\u00a0'));

  for (let k = 0; k < 9; k++) {
    await expect(lines(page)).toHaveCount(k);
    if (k === 8) await expect(pass(page)).toContainText('Готово');
    await turn(page, k);
  }
  await expect(page.getByRole('heading', { name: 'Хто тут зайвий?' })).toBeVisible();
  await expect(lines(page)).toHaveCount(9);

  // «Чия це лінія?»: a name leaves its own three lines, a tap on a line does the same, another tap brings all back.
  const slip = page.getByRole('button', { name: /^Гравець 2, 3 лінії$/ });
  await slip.click();
  await expect(slip).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.line.is-faded')).toHaveCount(6);
  await slip.click();
  await expect(page.locator('.line.is-faded')).toHaveCount(0);
  const b = (await page.locator('.paper__area').boundingBox())!;
  await page.mouse.click(b.x + b.width * 0.1, b.y + b.height * 0.2);
  await expect(page.locator('.line.is-faded')).toHaveCount(6);
  await expect(page.locator('.art-slip[aria-pressed="true"]')).toHaveText(g.players[g.first]!);

  await page.getByRole('button', { name: 'Голосуємо' }).click();
  await expect(page.locator('.answer--closed')).toHaveCount(2);
  expect(await page.locator('body').innerText()).not.toContain(g.word);
  await page.getByRole('button', { name: 'Ще поговоримо' }).click();
  await breathe(page);
  await page.getByRole('button', { name: 'Голосуємо' }).click();

  // Nothing moves when an answer opens.
  const places = () => page.locator('.answer, .paper').evaluateAll((all) => all.map((e) => { const r = (e.parentElement as HTMLElement).getBoundingClientRect(); return [r.top, r.height].map(Math.round).join(); }));
  await expect(page.locator('.answer--closed.is-armed')).toHaveCount(2);
  const closed = await places();
  await page.getByRole('button', { name: 'Відкрити, хто зайвий' }).click();
  await expect(page.getByRole('heading', { name: 'Зайвий художнику, що ми малювали?' })).toBeVisible();
  await expect(page.locator('.answer__names')).toHaveText(g.players[g.odd[0]!]!.replace(' ', '\u00a0'));
  expect(await places()).toEqual(closed);
  await page.getByRole('button', { name: 'Відкрити слово' }).click();
  await expect(page.locator('.answer__place')).toHaveText(g.word);
  await expect(page.locator('html')).toHaveClass(/is-bright/);
  // The odd one's three lines stay, the other six fade.
  await expect(page.locator('.line.is-faded')).toHaveCount(6);
  await page.getByRole('button', { name: 'Показати, як малювали' }).click();
  await expect(page.locator('.paper.is-replay')).toBeVisible();

  await page.getByRole('button', { name: 'Ще раунд' }).click();
  await expect(page.locator('.course__said')).toContainText('1 із 3');
  const next = (await stored(page))!;
  expect(next.word).not.toBe(g.word);
  expect(next.lines).toHaveLength(0);
});

test('the sheet: a brush is no line, a line waits for its owner, one can be drawn anew', async ({ page }) => {
  await open(page);
  await start(page, 4);
  const b = (await page.locator('.paper__area').boundingBox())!;
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForTimeout(300);
  await expect(pass(page)).not.toHaveClass(/is-armed/);

  await draw(page, [0.2, 0.2], [0.8, 0.2]);
  await expect(pass(page)).toHaveClass(/is-armed/);
  const first = await draft(page).getAttribute('d');
  expect(first).toMatch(/^M\d+ \d+Q/);
  // A second touch does not replace it.
  await draw(page, [0.2, 0.8], [0.8, 0.8]);
  await expect(draft(page)).toHaveAttribute('d', first!);
  await erase(page).click();
  await expect(draft(page)).toHaveAttribute('d', '');
  await expect(pass(page)).not.toHaveClass(/is-armed/);
  await draw(page, [0.2, 0.6], [0.8, 0.6]);
  await expect(pass(page)).toHaveClass(/is-armed/);

  // The next player's sheet does not take the finger that has just passed the phone on.
  await pass(page).click();
  await draw(page, [0.3, 0.3], [0.7, 0.3]);
  await expect(lines(page)).toHaveCount(1);
  await page.waitForTimeout(300);
  await expect(draft(page)).toHaveAttribute('d', '');
  const g = (await stored(page))!;
  expect(g.lines).toHaveLength(1);
  expect(g.lines[0]![1]).toBeGreaterThan(550);
  expect(g.lines[0]!.length).toBeLessThan(40);
  await page.waitForTimeout(550);
  // Off the edge of the paper the line stops at the edge.
  await draw(page, [0.5, 0.5], [1.4, 0.5]);
  await pass(page).click();
  await expect(lines(page)).toHaveCount(2);
  expect(Math.max(...(await stored(page))!.lines[1]!)).toBe(1000);
});

test('the menu: a line back, a turn skipped, a second look that everybody sees', async ({ page }) => {
  await open(page);
  await start(page, 3);
  const g = (await stored(page))!;
  await turn(page, 0);
  await turn(page, 1);
  await menu(page, 'Стерти попередню лінію');
  await expect(lines(page)).toHaveCount(1);
  // The line is gone from the sheet too, and its owner draws a new one.
  await expect(draft(page)).toHaveAttribute('d', '');
  await expect(pass(page)).not.toHaveClass(/is-armed/);
  await expect(page.locator('.toast')).toContainText('Лінію стерто');
  await expect(page.locator('.course__said')).toContainText('Лінія 2 із 9');
  await breathe(page);
  await menu(page, 'Пропустити чергу');
  await expect(page.locator('.course__said')).toContainText('Лінія 3 із 9');
  await breathe(page);

  await menu(page, 'Моя картка');
  await page.locator('.pick').nth(g.odd[0]!).click();
  await page.waitForTimeout(350);
  expect((await tapAndRead(page)).title).toBe('Зайвий');
  await page.getByRole('button', { name: 'Сховати' }).click();
  await expect(page.locator('.role-card')).toHaveCount(0);
  await page.waitForTimeout(550);
  for (let k = 2; k < 9; k++) await turn(page, k);
  await expect(page.getByText(`Дивилися картку ще раз: ${g.players[g.odd[0]!]}`)).toBeVisible();
  await expect(lines(page)).toHaveCount(8);

  // The last line may have been passed too soon as well.
  await menu(page, 'Стерти попередню лінію');
  await expect(page.locator('.paper--live')).toBeVisible();
  await expect(page.locator('.course__said')).toContainText('Лінія 9 із 9');
});

test('a drawing waits: after a reload, on the start screen and in the menu of games', async ({ page }) => {
  await open(page);
  await start(page, 3);
  await turn(page, 0);
  await turn(page, 1);
  await page.reload();
  await expect(page.locator('.game-tile--artist')).toContainText('Незавершена гра');
  await page.locator('.game-tile--artist').click();
  await expect(page.locator('.home__state')).toContainText('Намальовано ліній: 2 із 9.');
  await page.getByRole('button', { name: 'Продовжити' }).click();
  await expect(lines(page)).toHaveCount(2);
  // Back asks what to do; the drawing stays where it is.
  await page.goBack();
  await expect(page.locator('.sheet')).toContainText('Меню гри');
  await page.locator('.sheet').getByRole('button', { name: 'Роздати ще раз' }).click();
  await breathe(page);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Роздати ще раз' }).click();
  await expect(page.locator('.course__said')).toContainText('1 із 3');
  await page.getByRole('button', { name: 'Меню гри' }).click();
  await page.locator('.sheet').getByRole('button', { name: 'Вийти з гри' }).click();
  await expect(page.locator('.home__state')).toContainText('Картку подивилися 0 із 3.');
});

test('«back» in the middle of a line or right after it is the edge of the screen, not a wish to leave', async ({ page }) => {
  await open(page);
  await start(page, 3);
  await draw(page, [0.2, 0.2], [0.8, 0.4], false);
  await page.evaluate(() => history.back());
  await page.waitForTimeout(200);
  await expect(page.locator('.sheet')).toHaveCount(0);
  await page.mouse.up();
  await page.evaluate(() => history.back());
  await page.waitForTimeout(250);
  await expect(page.locator('.sheet')).toHaveCount(0);
  await expect(page.locator('.paper--live')).toBeVisible();
  await page.waitForTimeout(500);
  await page.evaluate(() => history.back());
  await expect(page.locator('.sheet')).toContainText('Меню гри');
});

test('the setup: two odd ones, one line each, only some themes', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await setPlayers(page, 9);
  await expect(page.getByRole('button', { name: 'Серед нас двоє зайвих' })).toBeVisible();
  await page.getByRole('button', { name: /^Малюємо/ }).click();
  await page.locator('.sheet').getByRole('radio', { name: '1', exact: true }).click();
  await page.locator('.sheet').getByRole('button', { name: 'Готово' }).click();
  await breathe(page);
  await page.getByRole('button', { name: /^Загадуємо/ }).click();
  const themes = page.locator('.sheet .toggle');
  const note = page.locator('.sheet .note');
  await expect(note).toHaveText(/^У грі \d+ тем/);
  await page.getByRole('button', { name: 'Вимкнути всі' }).click();
  await expect(note).toHaveText('Нічого не вибрано, тож загадуємо будь-що');
  await themes.nth(0).click();
  await expect(note).toHaveText('У грі 1 тема');
  await page.locator('.sheet').getByRole('button', { name: 'Готово' }).click();
  await expect(page.getByRole('button', { name: 'Загадуємо з теми «Тварини»' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Малюємо по одній лінії' })).toBeVisible();
  await breathe(page);
  await page.getByRole('button', { name: 'Роздати картки' }).click();
  const first = await tapAndRead(page);
  expect(first.note).toBe('Тема: тварини');
  await passOn(page);
  const g = (await stored(page))!;
  expect([g.odd.length, g.players.length]).toEqual([2, 9]);
});

test('fingers: a second one does not count, and a line survives a cancelled touch', async ({ page, browserName, isMobile }) => {
  test.skip(browserName !== 'chromium' || !isMobile, 'raw touches need Chrome’s protocol');
  await open(page);
  await start(page, 3);
  const b = (await page.locator('.paper__area').boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  const at = (x: number, y: number, id: number) => ({ x: b.x + b.width * x, y: b.y + b.height * y, id });
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', ...touchPoints: ReturnType<typeof at>[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  await send('touchStart', at(0.2, 0.5, 1));
  for (let i = 1; i <= 5; i++) await send('touchMove', at(0.2 + i * 0.05, 0.5, 1));
  await send('touchStart', at(0.45, 0.5, 1), at(0.5, 0.9, 2));
  for (let i = 1; i <= 5; i++) await send('touchMove', at(0.45 + i * 0.05, 0.5, 1), at(0.5, 0.9 - i * 0.02, 2));
  await send('touchCancel');
  await expect(pass(page)).toHaveClass(/is-armed/);
  await pass(page).click();
  await expect(lines(page)).toHaveCount(1);
  const line = (await stored(page))!.lines[0]!;
  const ys = line.filter((_, i) => i % 2);
  expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(5);
  expect(line.at(-2)! - line[0]!).toBeGreaterThan(400);
  // The page did not scroll under the finger.
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});
