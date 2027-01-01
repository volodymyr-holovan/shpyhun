import { test, expect, type Page } from '@playwright/test';
import { setPlayers, swipeOver } from './helpers';

/*
 * «Бункер» on one phone (docs/concepts/09-bunker.md §2, docs/concepts/12-redesign.md §7.4): the
 * fastest path through whole games, the secret deal and turn (the opening tap cannot pass, a swipe
 * opens nothing, blur hides, a reload never lands on an open dossier), the count to three, a named
 * player taken back at any time, the way back to the discussion, ties and the lot, the clock that
 * keeps its time, the record of the finale, second looks said out loud, and the 16+ sets.
 */

const GUARD = 950; // a list or a pad that has just come up takes no taps for 900 ms
const KEY = 'shpyhun.v1.bunker:';
const nb = (s: string) => s.replace(/\u00a0/g, ' ').trim();

interface Saved {
  game: { phase: string; round: number; turn: number; d: string[][]; shown: number[][]; out: ({ r: number; why: string } | null)[]; cat: { title: string }; threat: string[]; feat: string[]; featShown: number; finale: { step: number; took: (number | null)[] } | null; vote: { cand: number[]; pending: { seat: number } | null; lot: number | null } | null };
  clock?: { left: number; ends: number | null };
}
const saved = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)!) as unknown, `${KEY}game`) as Promise<Saved>;

async function openBunker(page: Page, seed: Record<string, unknown> = {}): Promise<void> {
  await page.goto('/');
  await page.evaluate(
    ([k, s]) => {
      localStorage.clear();
      for (const [name, v] of Object.entries(s as object)) localStorage.setItem(`${k as string}${name}`, JSON.stringify(v));
    },
    [KEY, seed] as const,
  );
  await page.reload();
  await page.locator('.game-tile--bunker').click();
  await expect(page.locator('.screen--bunker-home')).toBeVisible();
}

/** Home → setup (the count only) → briefing → «Роздати досьє». */
async function startGame(page: Page, n: number): Promise<void> {
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await setPlayers(page, n);
  await page.getByRole('button', { name: 'Почати гру' }).click();
  await expect(page.locator('.bk-briefing')).toBeVisible();
  await expect(page.locator('.bk-places')).toHaveText(`Місць ${Math.floor(n / 2)}, а вас ${n}.`);
  await primary(page, 'Роздати досьє');
}

/** Back into the unfinished game from the menu. */
async function comeBack(page: Page): Promise<void> {
  await page.reload();
  await page.locator('.game-tile--bunker').click();
  await page.getByRole('button', { name: 'Продовжити' }).click();
}

/** The one button at the bottom of a public screen, once it takes taps. */
async function primary(page: Page, name?: string | RegExp): Promise<void> {
  const b = page.locator('.dock .btn--primary');
  await expect(b).toHaveClass(/is-armed/);
  if (name) await expect(b).toHaveText(name);
  await b.click();
}

/** The pad of a cover, once it takes taps. */
async function tapPad(page: Page): Promise<void> {
  const pad = page.locator('.reveal-pad').first();
  await expect(pad).toHaveAttribute('aria-disabled', 'false');
  await pad.click();
}

/** Open the dossier on the cover and read its cards. */
async function openDossier(page: Page): Promise<string[]> {
  await tapPad(page);
  const card = page.locator('.bk-dossier');
  await expect(card).toBeVisible();
  return card.locator('.bk-prof, .bk-body-line, dd').allTextContents();
}

async function passOn(page: Page): Promise<void> {
  const pass = page.locator('.pass');
  await expect(pass).toHaveClass(/is-armed/);
  await pass.click();
  await expect(page.locator('.bk-dossier')).toHaveCount(0);
}

/** Deal every dossier; returns them in seat order. */
async function dealAll(page: Page, n: number): Promise<string[][]> {
  const out: string[][] = [];
  for (let i = 0; i < n; i++) {
    await expect(page.locator('.course__said')).toContainText(`${i + 1} із ${n}`);
    const cards = await openDossier(page);
    expect(cards).toHaveLength(6);
    out.push(cards);
    await passOn(page);
  }
  return out;
}

/** «Рахуємо до трьох» → the list to tap in. */
async function countToThree(page: Page): Promise<void> {
  await primary(page, 'Рахуємо до трьох');
  await expect(page.locator('.bk-count__n')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'У кого найбільше?' })).toBeVisible();
  await page.waitForTimeout(GUARD);
}

/** One step through whatever screen is up, the way a table would. Returns false at the end. */
async function step(page: Page, stopAt?: string): Promise<boolean> {
  if (stopAt && (await page.locator(stopAt).count())) return false;
  if (await page.locator('.bk-finale--story').count()) return false;
  if (await page.locator('.bk-turn').count()) {
    // The speaker's cover → the closed cards → «Відкрити всім».
    await tapPad(page);
    await expect(page.locator('.bk-picker')).toBeVisible();
    const due = Number(((await page.locator('.bk-commit').textContent()) ?? '').replace(/\D+/g, '') || 1);
    for (let i = 0; i < due; i++) await page.locator('.bk-pick').nth(i).click();
    await expect(page.locator('.bk-commit')).toHaveClass(/is-armed/);
    await page.locator('.bk-commit').click();
    await expect(page.locator('.bk-picker')).toHaveCount(0);
    await expect(page.locator('.bk-public')).toBeVisible();
    return true;
  }
  if (await page.locator('.bk-vote').count()) {
    await countToThree(page);
    await page.locator('.bk-cand').first().click();
    await expect(page.locator('.bk-excluded')).toBeVisible();
    return true;
  }
  if (await page.locator('.bk-roundstart, .bk-public, .bk-talk, .bk-excluded, .bk-finale').count()) {
    const before = await page.locator('.play').evaluate((e) => e.textContent);
    await primary(page);
    await expect.poll(() => page.locator('.play').evaluate((e) => e.textContent)).not.toBe(before);
    return true;
  }
  throw new Error('unknown screen');
}

async function playUntil(page: Page, stopAt?: string): Promise<void> {
  for (let guard = 0; guard < 400; guard++) if (!(await step(page, stopAt))) return;
  throw new Error('the game did not end');
}

/** Past round 1 (or `rounds` rounds) to the next open vote. */
async function toVote(page: Page): Promise<void> {
  await playUntil(page, '.bk-talk');
  await primary(page, 'Наступний раунд');
  await playUntil(page, '.bk-vote');
}

for (const n of [4, 6, 12]) {
  test(`a whole game for ${n} players: only the count is touched, nothing is judged`, async ({ page }) => {
    test.setTimeout(n === 12 ? 420_000 : 200_000);
    await openBunker(page);
    await startGame(page, n);
    const dossiers = await dealAll(page, n);
    // Professions are unique; the phone goes on the table after the last one.
    expect(new Set(dossiers.map((d) => d[0])).size).toBe(n);
    await expect(page.locator('.bk-roundstart')).toContainText('Цього разу без голосування.');
    // Four, six and twelve all get the short game.
    await expect(page.locator('.course__said')).toContainText('Раунд 1 із 3');
    await primary(page, 'Почати коло');
    // Round 1: professions only, straight to public cards.
    await expect(page.getByText('Переконай усіх, що тебе варто взяти.')).toBeVisible();
    await expect(page.locator('.bk-open__value')).toHaveText(dossiers[0]![0]!);
    await playUntil(page, '.bk-talk');
    // Only what is open is in the document, and how much is not is said in words.
    const body = (await page.locator('main').textContent()) ?? '';
    for (const d of dossiers) for (const x of d.slice(1)) expect(body).not.toContain(x);
    // Everybody has one open card: all of them at once, to compare.
    await expect(page.locator('.bk-all li')).toHaveCount(n);
    for (const [i, d] of dossiers.entries()) await expect(page.locator('.bk-all li').nth(i)).toContainText(d[0]!);

    await playUntil(page);
    // The finale: no verdict, a question, and «Ще гра».
    await expect(page.getByRole('heading', { name: 'Як вам там жилося?' })).toBeVisible();
    await expect(page.getByText('А ви нагорі? Вижили?')).toBeVisible();
    const end = await saved(page);
    expect(end.game.out.filter((o) => o === null)).toHaveLength(Math.floor(n / 2));
    expect(end.game.round).toBe(3);
    await page.getByRole('button', { name: 'Усі досьє' }).click();
    const board = (await page.locator('.bk-board').textContent()) ?? '';
    for (const d of dossiers) expect(board).toContain(d[5]!);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(GUARD);
    await primary(page, 'Ще гра');
    await expect(page.locator('.bk-briefing')).toBeVisible();
    const again = await saved(page);
    expect(again.game.cat.title).not.toBe(end.game.cat.title);
    expect(again.game.d.flatMap((d) => d.slice(2)).filter((x) => end.game.d.flat().includes(x))).toEqual([]);
  });
}

test('deal: the opening tap cannot pass, a swipe opens nothing, a double tap cannot open the next dossier', async ({ page }) => {
  await openBunker(page);
  await startGame(page, 4);
  await expect(page.locator('.pass')).toHaveCount(0);
  await page.waitForTimeout(GUARD);
  await swipeOver(page);
  await expect(page.locator('.bk-dossier')).toHaveCount(0);
  await page.waitForTimeout(GUARD);
  const armedAtClick = await page.evaluate(async () => {
    const pad = document.querySelector<HTMLElement>('.reveal-pad')!;
    const r = pad.getBoundingClientRect();
    const at = { bubbles: true, isPrimary: true, button: 0, pointerId: 7, pointerType: 'touch', clientX: r.x + 20, clientY: r.y + 20 };
    pad.dispatchEvent(new PointerEvent('pointerdown', at));
    pad.dispatchEvent(new PointerEvent('pointerup', at));
    await new Promise((ok) => requestAnimationFrame(() => ok(null)));
    const b = document.querySelector<HTMLButtonElement>('.pass')!;
    const armed = b.classList.contains('is-armed');
    b.click();
    return armed;
  });
  expect(armedAtClick).toBe(false);
  await expect(page.locator('.course__said')).toContainText('1 із 4');
  await expect(page.locator('.bk-dossier')).toHaveCount(1);
  await expect(page.locator('.pass')).toHaveClass(/is-armed/);
  await page.evaluate(async () => {
    document.querySelector<HTMLButtonElement>('.pass')!.click();
    await new Promise((ok) => requestAnimationFrame(() => ok(null)));
    const pad = document.querySelector<HTMLElement>('.reveal-pad')!;
    const r = pad.getBoundingClientRect();
    const at = { bubbles: true, isPrimary: true, button: 0, pointerId: 8, pointerType: 'touch', clientX: r.x + 20, clientY: r.y + 20 };
    pad.dispatchEvent(new PointerEvent('pointerdown', at));
    pad.dispatchEvent(new PointerEvent('pointerup', at));
  });
  await expect(page.locator('.course__said')).toContainText('2 із 4');
  await page.waitForTimeout(250);
  await expect(page.locator('.bk-dossier')).toHaveCount(0);
});

test('a double tap never presses the button that comes up under it', async ({ page }) => {
  test.setTimeout(180_000);
  await openBunker(page);
  /** Two quick taps at one spot: the second lands on whatever is there by then. */
  const twice = async (name: string) => {
    const b = page.getByRole('button', { name }).first();
    await expect(b).toBeEnabled();
    const box = (await b.boundingBox())!;
    const at = [box.x + box.width / 4, box.y + box.height / 2] as const;
    await page.mouse.click(...at);
    await page.waitForTimeout(250);
    await page.mouse.click(...at);
    await page.waitForTimeout(250);
  };
  await twice('Нова гра');
  await expect(page.getByRole('button', { name: 'Почати гру' })).toBeVisible();
  await setPlayers(page, 4);
  await twice('Почати гру');
  await expect(page.locator('.bk-briefing')).toBeVisible();
  await twice('Роздати досьє');
  await expect(page.locator('.bk-cover')).toBeVisible();
  await expect(page.locator('.bk-dossier')).toHaveCount(0);
  await dealAll(page, 4);
  await playUntil(page, '.bk-talk');
  await twice('Наступний раунд');
  await expect(page.locator('.bk-roundstart')).toBeVisible();
  await playUntil(page, '.bk-vote');
  await twice('Ще поговоримо');
  await expect(page.locator('.bk-talk')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await playUntil(page, '.bk-vote');
  await countToThree(page);
  await page.locator('.bk-cand').first().click();
  await twice('Скасувати');
  await expect(page.locator('.bk-vote')).toBeVisible();
  await page.waitForTimeout(GUARD);
  await page.locator('.bk-cand').first().click();
  await twice('Відкрити досьє');
  await expect(page.locator('.bk-opened')).toBeVisible();
});

test('deal: leaving the app hides the dossier; a second look is public; a reload never lands on an open dossier', async ({ page }) => {
  await openBunker(page);
  await startGame(page, 4);
  const first = await openDossier(page);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.locator('.bk-dossier')).toHaveCount(0);
  await expect(page.getByText('Досьє сховано. Якщо відкриєте ще раз, усі потім побачать, що ви дивилися двічі.')).toBeVisible();
  const left = (await page.locator('main').textContent()) ?? '';
  for (const x of first) expect(left).not.toContain(x);
  // «Глянути ще раз» is counted.
  await page.getByRole('button', { name: 'Глянути ще раз' }).click();
  await expect(page.locator('.bk-dossier')).toBeVisible();
  await passOn(page);
  // Player 2 opens the dossier; the page reloads with it open.
  await openDossier(page);
  await page.reload();
  await expect(page.locator('.game-tile--bunker')).toContainText('Незавершена гра');
  await page.locator('.game-tile--bunker').click();
  await expect(page.locator('.home__state')).toHaveText('Гру не завершено. Досьє подивилися 2 із 4.');
  await page.getByRole('button', { name: 'Продовжити' }).click();
  await expect(page.locator('.course__said')).toContainText('2 із 4');
  await expect(page.locator('.bk-dossier')).toHaveCount(0);
  await expect(page.getByText('Досьє сховано')).toBeVisible();
  await passOn(page);
  await expect(page.locator('.course__said')).toContainText('3 із 4');
  for (let i = 0; i < 2; i++) {
    await openDossier(page);
    await passOn(page);
  }
  // Everybody hears about the second look as soon as the phone lies on the table.
  await expect(page.locator('.bk-audit')).toHaveText(/^Своє досьє дивилися ще раз: №\s1\s×1$/);
});

test('back during the game asks before leaving', async ({ page }) => {
  await openBunker(page);
  await startGame(page, 4);
  await openDossier(page);
  await page.goBack();
  await expect(page.getByRole('alertdialog')).toContainText('Перервати гру?');
  await expect(page.locator('.bk-dossier')).toHaveCount(0); // nothing private lies under the question
  await page.getByRole('button', { name: 'Грати далі' }).click();
  await expect(page.locator('.deal')).toBeVisible();
  await page.goBack();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Вийти з гри' }).click();
  await expect(page.locator('.home__state')).toContainText('Гру не завершено.');
  // The count can be changed in the middle: a new deal follows.
  await page.getByRole('button', { name: 'Продовжити' }).click();
  await page.goBack();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Змінити гравців' }).click();
  await setPlayers(page, 5);
  await page.getByRole('dialog').getByRole('button', { name: 'Роздати ще раз' }).click();
  await expect(page.locator('.bk-places')).toHaveText('Місць 2, а вас 5.');
});

test('turns: a reload in each sub-state resumes per the table, never in the picker after a commit', async ({ page }) => {
  test.setTimeout(180_000);
  await openBunker(page);
  await startGame(page, 4);
  await dealAll(page, 4);
  await playUntil(page, '.bk-talk');
  await primary(page, 'Наступний раунд');
  await primary(page, 'Почати коло');
  // The cover → reload → the same cover.
  await expect(page.locator('.bk-cover')).toContainText('Решта — не дивіться.');
  await comeBack(page);
  await expect(page.locator('.bk-cover')).toContainText('Решта — не дивіться.');
  // The picker → reload → hidden, nothing committed; reopening is counted.
  await tapPad(page);
  await expect(page.locator('.bk-picker')).toBeVisible();
  await page.locator('.bk-pick').nth(0).click();
  await comeBack(page);
  await expect(page.locator('.bk-picker')).toHaveCount(0);
  await expect(page.getByText('Досьє сховано')).toBeVisible();
  await page.getByRole('button', { name: 'Глянути ще раз' }).click();
  await expect(page.locator('.bk-pick.is-on')).toHaveCount(0);
  // Commit → reload → the public card, never the picker.
  await expect(page.locator('.bk-commit')).toHaveText('Обери 2 картки');
  await page.locator('.bk-pick').nth(0).click();
  await expect(page.locator('.bk-commit')).toHaveText('Обери картку');
  await expect(page.locator('.bk-commit')).not.toHaveClass(/is-armed/);
  await page.locator('.bk-pick').nth(1).click();
  await expect(page.locator('.bk-commit')).toHaveClass(/is-armed/);
  await page.locator('.bk-commit').click();
  await expect(page.locator('.bk-public')).toBeVisible();
  const card = await page.locator('.bk-open').textContent();
  await comeBack(page);
  await expect(page.locator('.bk-open')).toHaveText(card!);
  await expect(page.locator('.bk-picker')).toHaveCount(0);
  // The second look is on the public screen before the vote.
  await playUntil(page, '.bk-vote');
  await expect(page.locator('.bk-audit')).toHaveText(/^Своє досьє дивилися ще раз: №\s2\s×1$/);
});

test('the vote: a named player can be taken back at any time, the dossier opens on a tap only', async ({ page }) => {
  test.setTimeout(180_000);
  await openBunker(page);
  await startGame(page, 4);
  const dossiers = await dealAll(page, 4);
  await toVote(page);
  await expect(page.getByRole('heading', { name: 'Кого не беремо?' })).toBeVisible();
  await countToThree(page);
  await page.locator('.bk-cand').nth(2).click();
  // Named, and nothing more: no dialog, no countdown, the hidden cards stay hidden.
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.locator('.bk-name')).toContainText('вибуває');
  expect(nb((await page.locator('.bk-name__who').textContent())!)).toBe('№ 3');
  await page.waitForTimeout(6000);
  expect((await page.locator('main').textContent()) ?? '').not.toContain(dossiers[2]![5]!);
  await comeBack(page);
  await expect(page.locator('.bk-name')).toContainText('вибуває');
  await page.getByRole('button', { name: 'Скасувати' }).click();
  // Back at the vote; another player is named and the dossier opens.
  await expect(page.locator('.bk-vote')).toBeVisible();
  expect((await saved(page)).game.out).toEqual([null, null, null, null]);
  if (await page.getByRole('button', { name: 'Рахуємо до трьох' }).count()) await countToThree(page);
  await page.waitForTimeout(GUARD);
  await page.locator('.bk-cand').nth(1).click();
  await primary(page, 'Відкрити досьє');
  await expect(page.locator('.bk-outname')).toHaveText(/^№\s2$/);
  await expect(page.getByText('Поза бункером. Говорить і голосує далі.')).toBeVisible();
  const open = (await page.locator('.bk-opened').textContent()) ?? '';
  for (const x of dossiers[1]!) expect(open).toContain(x);
  // The pager of the next round skips whoever is out.
  await primary(page, 'Наступний раунд');
  await playUntil(page, '.bk-talk');
  await expect(page.locator('.bk-pages__count')).toHaveText(/^\d із 3$/); // it opens at whoever began the round
  for (let i = 0; i < 3; i++) {
    await expect(page.locator('.bk-pages__name')).toHaveText(/^№\s[134]$/);
    await page.getByRole('button', { name: 'Наступний гравець' }).click();
  }
  // How much is not open yet is said in words. The halves of the card and the keys turn the page too.
  await expect(page.getByText(/^Ще приховано: \d$/)).toHaveCount(1);
  const name = nb((await page.locator('.bk-pages__name').textContent())!);
  await page.locator('.bk-pages__page').click({ position: { x: 300, y: 60 } });
  await expect(page.locator('.bk-pages__name')).not.toHaveText(name);
  await page.keyboard.press('ArrowLeft');
  await expect.poll(async () => nb((await page.locator('.bk-pages__name').textContent())!)).toBe(name);
});

test('the vote goes back to the discussion, and a second tap lands on nobody', async ({ page }) => {
  test.setTimeout(180_000);
  await openBunker(page);
  await startGame(page, 4);
  await dealAll(page, 4);
  await toVote(page);
  await page.getByRole('button', { name: 'Ще поговоримо' }).click();
  await expect(page.locator('.bk-talk')).toBeVisible();
  await primary(page, 'Голосуємо');
  // After the count the way back is in the ⋯ menu; the vote then starts from the beginning.
  await countToThree(page);
  await page.getByRole('button', { name: 'Меню гри' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Ще поговоримо' }).click();
  await expect(page.locator('.bk-talk')).toBeVisible();
  await primary(page, 'Голосуємо');
  await expect(page.getByRole('heading', { name: 'Кого не беремо?' })).toBeVisible();
  // The list comes up under fingers that are still pointing: an early tap names nobody.
  await primary(page, 'Рахуємо до трьох');
  await page.locator('.bk-cand').first().waitFor();
  await page.evaluate(() => document.querySelector<HTMLButtonElement>('.bk-cand')!.click());
  await page.waitForTimeout(200);
  await expect(page.locator('.bk-vote')).toBeVisible();
  expect((await saved(page)).game.phase).toBe('vote');
});

test('a tie: a word each on the clock, a second vote between them, the lot kept across a reload', async ({ page }) => {
  test.setTimeout(150_000);
  await openBunker(page, { setup: { count: 4, plan: 'auto', speech: 30, discussion: 0, modules: [] } });
  await startGame(page, 4);
  await dealAll(page, 4);
  await toVote(page);
  const even = async (a: number, b: number) => {
    await countToThree(page);
    await page.getByRole('button', { name: 'Порівну' }).click();
    const sheet = page.getByRole('dialog');
    await expect(sheet.getByRole('button', { name: 'Готово' })).toBeDisabled();
    await sheet.locator('.pick').nth(a).click();
    await sheet.locator('.pick').nth(b).click();
    await sheet.getByRole('button', { name: 'Готово' }).click();
  };
  await even(0, 3);
  await expect(page.getByRole('heading', { name: 'Порівну' })).toBeVisible();
  await expect(page.locator('.bk-cand')).toHaveCount(2);
  await primary(page, 'Дати слово');
  await expect(page.locator('.bk-clock__time')).toHaveText(/^0:(30|2\d)$/);
  await primary(page, /^Далі №\s4$/);
  await primary(page, 'Голосуємо ще раз');
  // The second vote is between the two only; the same again means the lot.
  await expect(page.locator('.bk-cand')).toHaveCount(2);
  await expect(page.getByText('Голосуємо ще раз, лише між ними')).toBeVisible();
  await even(0, 1);
  await expect(page.getByRole('heading', { name: 'Знову порівну' })).toBeVisible();
  await primary(page, 'Тягнути жереб');
  await expect(page.getByText('Так випав жереб.')).toBeVisible();
  const lot = nb((await page.locator('.bk-name__who').textContent())!);
  expect(['№ 1', '№ 4']).toContain(lot);
  await comeBack(page);
  expect(nb((await page.locator('.bk-name__who').textContent())!)).toBe(lot);
  // The lot stands: no second draw, and no way round it.
  for (const name of ['Скасувати', 'Тягнути жереб']) await expect(page.getByRole('button', { name })).toHaveCount(0);
  await page.getByRole('button', { name: 'Меню гри' }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Ще поговоримо' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await primary(page, 'Відкрити досьє');
  expect(nb((await page.locator('.bk-outname').textContent())!)).toBe(lot);
});

test('«Back» in the very moment a sheet or a dossier opens closes that, not the game', async ({ page }) => {
  await openBunker(page);
  await startGame(page, 4);
  await dealAll(page, 4);
  await playUntil(page, '.bk-talk');
  /** Tap, and press Escape as soon as it is drawn: before the browser has painted it. */
  const tapAndBack = (name: string) =>
    page.evaluate(async (label) => {
      [...document.querySelectorAll('button')].find((b) => b.textContent === label)!.click();
      for (let i = 0; i < 20 && !document.querySelector('[role=dialog]'); i++) await Promise.resolve();
      const drawn = !!document.querySelector('[role=dialog]');
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      return drawn;
    }, name);
  for (const name of ['Що відкрито', 'Моє досьє']) {
    await expect(page.getByRole('button', { name })).toBeEnabled();
    await page.waitForTimeout(500);
    expect(await tapAndBack(name), name).toBe(true);
    await expect(page.locator('.layer--sheet')).toHaveCount(0);
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
  }
});

test('the clock keeps its time while a dossier covers it, and after a vote opened too early', async ({ page }) => {
  test.setTimeout(150_000);
  await openBunker(page, { setup: { count: 4, plan: 'auto', speech: 0, discussion: 180, modules: [] } });
  await startGame(page, 4);
  await dealAll(page, 4);
  await playUntil(page, '.bk-talk');
  const left = async () => {
    const [m, s] = (await page.locator('.bk-clock__time').textContent())!.split(':').map(Number);
    return m! * 60 + s!;
  };
  await page.waitForTimeout(2500);
  const before = await left();
  expect(before).toBeLessThan(180);
  // «Моє досьє»: ten seconds under a cover cost the argument nothing.
  await page.getByRole('button', { name: 'Моє досьє' }).click();
  await page.getByRole('dialog').locator('.pick').nth(0).click();
  await expect(page.locator('.bk-recheck')).toBeVisible();
  await page.waitForTimeout(5000);
  await page.getByRole('button', { name: 'Назад' }).click();
  await expect(page.locator('.bk-clock__time')).toBeVisible();
  expect(await left()).toBeGreaterThanOrEqual(before - 2);
  // A sheet does not touch it: the table goes on arguing.
  await page.getByRole('button', { name: 'Що відкрито' }).click();
  await expect(page.locator('.layer--sheet')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.layer--sheet')).toHaveCount(0);
  expect(await left()).toBeLessThanOrEqual(before);
  // The buttons under a closed sheet sleep for a moment (LAYER_GUARD_MS).
  await page.waitForTimeout(500);
  // Paused by hand, it stays paused; a minute can be added.
  await page.getByRole('button', { name: 'Пауза' }).click();
  const paused = await left();
  await page.getByRole('button', { name: 'Додати хвилину' }).click();
  expect(await left()).toBe(paused + 60);
  await page.getByRole('button', { name: 'Далі', exact: true }).click();
  await primary(page, 'Наступний раунд');
  await expect(page.locator('.bk-roundstart')).toBeVisible();
  await playUntil(page, '.bk-talk');
  await page.waitForTimeout(2500);
  const talk = await left();
  await primary(page, 'Голосуємо');
  await page.waitForTimeout(4000);
  await page.getByRole('button', { name: 'Ще поговоримо' }).click();
  expect(await left()).toBeGreaterThanOrEqual(talk - 2);
  expect(await left()).toBeLessThanOrEqual(talk);
});

test('the finale: what the table has, who takes the threats on, and the story made of it', async ({ page }) => {
  test.setTimeout(180_000);
  await openBunker(page);
  await startGame(page, 4);
  await dealAll(page, 4);
  await playUntil(page, '.bk-talk');
  await page.getByRole('button', { name: 'Меню гри' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Одразу до фіналу' }).click();
  await page.waitForTimeout(400);
  await page.getByRole('alertdialog').getByRole('button', { name: 'До фіналу' }).click();
  await expect(page.getByRole('heading', { name: 'У бункері' })).toBeVisible();
  const { game } = await saved(page);
  for (let seat = 0; seat < 4; seat++) {
    // The threats are in no document before their turn.
    const html = await page.content();
    for (const x of game.threat) expect(html).not.toContain(x);
    await primary(page);
    for (const x of game.d[seat]!.slice(1)) await expect(page.locator('.bk-open')).toContainText(x);
  }
  await primary(page, 'До загроз');
  await expect(page.locator('.band__meta')).toHaveText('Загроза 1 із 2');
  await expect(page.locator('.bk-threat')).toHaveText(game.threat[0]!);
  for (const x of game.feat) await expect(page.locator('.bk-have')).toContainText(x);
  await expect(page.locator('.bk-takers')).toContainText(game.d[2]![0]!); // everybody with the profession
  await page.locator('.bk-cand', { hasText: /№\s3/ }).click();
  await page.locator('.bk-cand', { hasText: /№\s2/ }).click(); // changed their minds
  await expect(page.locator('.bk-cand.is-on')).toHaveCount(1);
  await comeBack(page);
  await expect(page.locator('.bk-cand.is-on')).toContainText(/№\s2/);
  await primary(page, 'Далі');
  await page.getByRole('button', { name: 'Ніхто' }).click();
  await primary(page, 'Що було далі');
  const story = page.locator('.bk-story');
  await expect(story).toContainText(game.cat.title);
  await expect(story.locator('li').nth(0)).toContainText(game.threat[0]!);
  await expect(story.locator('li').nth(0)).toContainText(new RegExp(`Береться №\\s2, ${game.d[1]![0]!.slice(1)}`.replace(/, (.)/, ', .$1'), 'iu'));
  await expect(story.locator('li').nth(1)).toContainText('Ніхто не взявся.');
  await expect(story).not.toContainText('Вижили?'); // nobody was left outside
  // Another number of people for the next game, without the setup.
  await page.getByRole('button', { name: 'Хто грає' }).click();
  await setPlayers(page, 7);
  await page.getByRole('dialog').getByRole('button', { name: 'Готово' }).click();
  await page.waitForTimeout(500); // nothing lies under the tap that closed the sheet
  await primary(page, 'Ще гра');
  await expect(page.locator('.bk-places')).toHaveText('Місць 3, а вас 7.');
  await expect.poll(async () => (await saved(page)).game.finale).toBeNull();
});

test('a second look is said out loud, and somebody who leaves during a vote starts it again', async ({ page }) => {
  test.setTimeout(180_000);
  await openBunker(page);
  await startGame(page, 6);
  const dossiers = await dealAll(page, 6);
  await playUntil(page, '.bk-talk');
  // «Моє досьє» → «№ 3» → the cover → open → «Сховати»: counted on that dossier.
  await page.getByRole('button', { name: 'Моє досьє' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^№\s3/ }).click();
  await expect(page.getByText('Решта — відверніться.')).toBeVisible();
  expect(await openDossier(page)).toEqual(dossiers[2]);
  await expect(page.locator('.bk-hidebtn')).toHaveClass(/is-armed/);
  await page.locator('.bk-hidebtn').click();
  await expect(page.locator('.bk-dossier')).toHaveCount(0);
  await expect(page.locator('.bk-audit')).toHaveText(/^Своє досьє дивилися ще раз: №\s3\s×1$/);
  // Round 2, then the vote; someone leaves during it.
  await primary(page, 'Наступний раунд');
  await playUntil(page, '.bk-vote');
  await expect(page.locator('.bk-audit')).toContainText(/№\s3/);
  await countToThree(page);
  await page.getByRole('button', { name: 'Меню гри' }).click();
  await page.getByRole('button', { name: 'Хтось пішов' }).click();
  await page.getByRole('dialog').locator('.pick').nth(5).click();
  await page.waitForTimeout(400);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Далі без цього гравця' }).click();
  // The vote starts again, one player fewer.
  await expect(page.getByRole('button', { name: 'Рахуємо до трьох' })).toBeVisible();
  await expect(page.locator('.bk-cand')).toHaveCount(5);
  expect((await saved(page)).game.out[5]).toEqual({ r: 2, why: 'left' });
});

test('a game saved by 1.5.0 goes on where it stopped', async ({ page }) => {
  test.setTimeout(180_000);
  await openBunker(page);
  await startGame(page, 4);
  await dealAll(page, 4);
  await toVote(page);
  await countToThree(page);
  await page.locator('.bk-cand').first().click();
  await expect(page.locator('.bk-name')).toContainText('вибуває');
  // As 1.5.0 wrote it: a deadline on the exclusion, long gone, and no record of cards in the history.
  await page.evaluate((k) => {
    const s = JSON.parse(localStorage.getItem(`${k}game`)!);
    s.game.vote.pending.until = 5000;
    s.until = 5000;
    s.hands = [1, 0, 0, 0];
    delete s.clock;
    localStorage.setItem(`${k}game`, JSON.stringify(s));
    localStorage.setItem(`${k}history`, JSON.stringify({ games: [{ cat: '0123abcd', feat: ['0123abcd'] }] }));
  }, KEY);
  await comeBack(page);
  await expect(page.locator('.bk-name')).toContainText('вибуває');
  await primary(page, 'Відкрити досьє');
  await expect(page.locator('.bk-outname')).toBeVisible();
  await expect(page.locator('.notice')).toHaveCount(0);
});

test('16+: the setup says it is in; an imported 16+ set asks before it plays', async ({ page, browserName }) => {
  // Playwright holds Firefox's file picker back, which Firefox reports as «cancel» before the file is chosen.
  if (browserName === 'firefox') await page.addInitScript(() => window.addEventListener('cancel', (e) => e.stopImmediatePropagation(), true));
  await openBunker(page);
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await expect(page.locator('.says')).toContainText('Картки з набору «Базовий»');
  await page.getByRole('button', { name: /^Картки з/ }).click();
  await page.getByRole('switch', { name: /^16\+/ }).click({ force: true });
  await expect(page.getByRole('alertdialog')).toContainText('Узяти набір 16+?');
  await page.waitForTimeout(400);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Узяти' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Готово' }).click();
  await expect(page.locator('.says')).toContainText('Картки з наборів «Базовий», «16+»');
  await page.goBack();
  // Import a 16+ set from a file: it arrives switched off, and switching it on asks first.
  await page.getByRole('button', { name: 'Набори' }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Додати з файлу' }).click();
  const file = {
    format: 'shpyhun-bunker',
    version: 1,
    name: 'Нічна зміна',
    rating: '16',
    hobby: [{ t: 'Покер на сірники' }, { t: 'Нічні прогулянки' }],
  };
  await (await chooser).setFiles({ name: 'night.shpyhun-bunker.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  const row = page.locator('.bk-sets > li', { hasText: 'Нічна зміна' });
  await expect(row).toBeVisible();
  const sw = row.getByRole('switch');
  await expect(sw).not.toBeChecked();
  // The import toast sits over the bottom rows for a few seconds; a forced tap would land on it.
  await expect(page.locator('.toasts *')).toHaveCount(0, { timeout: 10_000 });
  await sw.click({ force: true });
  await page.waitForTimeout(400);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Узяти' }).click();
  await expect(sw).toBeChecked();
});
