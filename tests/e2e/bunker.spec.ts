import { test, expect, type Page } from '@playwright/test';
import { setPlayers, swipeOver } from './helpers';

/*
 * «Бункер» on one phone (docs/concepts/09-bunker.md §2, §10.2): the fastest path through whole games,
 * the secret deal and turn (the opening tap cannot pass, a swipe opens nothing, blur hides, a reload
 * never lands on an open dossier), the open vote with counts, ties and the lot, the undo, the public
 * re-check audit, «Гравець пішов», and the 16+ modules.
 */

const GUARD = 520; // the hand-over guard (450 ms) plus a margin

async function openBunker(page: Page): Promise<void> {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('.game-tile--bunker').click();
  await expect(page.locator('.screen--bunker-home')).toBeVisible();
}

/** Home → setup (count only) → briefing → «Роздати досьє». */
async function startGame(page: Page, n: number): Promise<void> {
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await setPlayers(page, n);
  await page.getByRole('button', { name: 'Далі' }).click();
  await expect(page.locator('.bk-briefing')).toBeVisible();
  await expect(page.locator('.bk-places')).toHaveAttribute('aria-label', `Місць: ${Math.floor(n / 2)} · у грі: ${n}`);
  await page.getByRole('button', { name: 'Роздати досьє' }).click();
}

/** Open the dossier on the cover (a tap, after the hand-over guard) and read its six rows. */
async function openDossier(page: Page): Promise<string[]> {
  await page.waitForTimeout(GUARD);
  await page.locator('.reveal-pad').first().click();
  const card = page.locator('.bk-secret');
  await expect(card).toBeVisible();
  return card.locator('.bk-row__value').allTextContents();
}

async function passOn(page: Page): Promise<void> {
  const pass = page.locator('.pass');
  await expect(pass).toHaveClass(/is-armed/);
  await pass.click();
  await expect(page.locator('.bk-secret')).toHaveCount(0);
}

/** Deal every dossier; returns them in seat order. */
async function dealAll(page: Page, n: number): Promise<string[][]> {
  const out: string[][] = [];
  for (let i = 0; i < n; i++) {
    await expect(page.locator('.bk-band__meta')).toHaveText(`${i + 1} з ${n}`);
    const rows = await openDossier(page);
    expect(rows).toHaveLength(6);
    out.push(rows);
    await passOn(page);
  }
  return out;
}

/** The exclusion and leave confirmations ignore input for 300 ms after they open (a double tap lands nowhere). */
async function confirmYes(page: Page): Promise<void> {
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await page.waitForTimeout(350);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Так' }).click();
}

const dockPrimary = (page: Page) => page.locator('.bk-dock .btn--primary').last();

/** One step through whatever public or secret screen is up, the way a table would. Returns false at the end. */
async function step(page: Page, opts: { stopAt?: string } = {}): Promise<boolean> {
  if (opts.stopAt && (await page.locator(opts.stopAt).count())) return false;
  if (await page.locator('.bk-finale').count()) {
    if (await page.getByRole('button', { name: 'Ще гра' }).count()) return false;
    const open = page.getByRole('button', { name: /^Відкрити/ });
    await page.waitForTimeout(450);
    if (await open.count()) await open.click();
    else await page.getByRole('button', { name: 'Далі' }).click();
    return true;
  }
  if (await page.locator('.bk-roundstart').count()) {
    await page.waitForTimeout(GUARD);
    await page.getByRole('button', { name: 'Почати коло' }).click();
    return true;
  }
  if (await page.locator('.bk-turn').count()) {
    // The speaker's cover → the private picker → «Розкрити».
    await page.waitForTimeout(GUARD);
    await page.locator('.reveal-pad').first().click();
    await expect(page.locator('.bk-secret')).toBeVisible();
    const due = Number(((await page.locator('.bk-picker__note').textContent()) ?? '').replace(/\D+/g, ''));
    for (let i = 0; i < due; i++) await page.locator('.bk-pick').nth(i).click();
    await expect(page.locator('.bk-commit')).toHaveClass(/is-armed/);
    await page.locator('.bk-commit').click();
    await expect(page.locator('.bk-secret')).toHaveCount(0);
    await expect(page.locator('.bk-public')).toBeVisible();
    return true;
  }
  if (await page.locator('.bk-public, .bk-pagerscreen, .bk-word').count()) {
    await page.waitForTimeout(GUARD);
    await dockPrimary(page).click();
    return true;
  }
  if (await page.locator('.bk-vote').count()) {
    await page.getByRole('button', { name: 'Рахую' }).click();
    await expect(page.locator('.bk-cand').first()).toBeEnabled({ timeout: 6000 });
    await page.locator('.bk-cand').first().click();
    await expect(page.locator('.bk-exclude')).toHaveClass(/is-armed/);
    await page.locator('.bk-exclude').click();
    await confirmYes(page);
    return true;
  }
  if (await page.locator('.bk-excluded--pending').count()) {
    await expect(page.locator('.bk-excluded--pending')).toHaveCount(0, { timeout: 8000 });
    return true;
  }
  if (await page.locator('.bk-excluded').count()) {
    await dockPrimary(page).click();
    return true;
  }
  throw new Error('unknown screen');
}

async function playUntil(page: Page, stopAt?: string): Promise<void> {
  for (let guard = 0; guard < 400; guard++) if (!(await step(page, stopAt ? { stopAt } : {}))) return;
  throw new Error('the game did not end');
}

for (const n of [4, 6, 12]) {
  test(`a whole game for ${n} players: only the count is touched, nothing is judged`, async ({ page }) => {
    test.setTimeout(n === 12 ? 240_000 : 150_000);
    await openBunker(page);
    await startGame(page, n);
    const dossiers = await dealAll(page, n);
    // Professions are unique; every dossier has the same six rows.
    expect(new Set(dossiers.map((d) => d[0])).size).toBe(n);
    // Round 1: professions only, straight to public cards.
    await expect(page.locator('.bk-roundstart')).toBeVisible();
    await expect(page.locator('.bk-voteline')).toHaveText('Без голосування');
    await page.waitForTimeout(GUARD);
    await page.getByRole('button', { name: 'Почати коло' }).click();
    await expect(page.locator('.bk-public')).toBeVisible();
    await expect(page.getByText('Переконай усіх, що тебе варто взяти.')).toBeVisible();
    await expect(page.locator('.bk-public__hero')).toHaveText(dossiers[0]![0]!);
    await playUntil(page, '.bk-pagerscreen');
    // The pager names players by seat and profession; hidden traits never reach the DOM.
    const body = (await page.locator('main').textContent()) ?? '';
    for (const d of dossiers) {
      expect(body).not.toContain(d[5]!); // the fact is still hidden for everyone
    }
    await expect(page.locator('.bk-band__count')).toHaveText(`1 / ${n}`);
    await page.locator('.bk-pager').click({ position: { x: 300, y: 120 } });
    await expect(page.locator('.bk-band__count')).toHaveText(`2 / ${n}`);
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('.bk-band__count')).toHaveText(`1 / ${n}`);
    await playUntil(page);
    // The finale: no verdict, the close line, and «Ще гра».
    await expect(page.getByText('Розкажіть, як вам жилося під землею.')).toBeVisible();
    await expect(page.locator('.bk-places')).toHaveAttribute('aria-label', `Місць: ${Math.floor(n / 2)} · у грі: ${Math.floor(n / 2)}`);
    await page.getByRole('button', { name: 'Усі досьє' }).click();
    const board = (await page.locator('.bk-board').textContent()) ?? '';
    for (const d of dossiers) expect(board).toContain(d[5]!);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Ще гра' }).click();
    await expect(page.locator('.bk-briefing')).toBeVisible();
  });
}

test('deal: the opening tap cannot pass, a swipe opens nothing, a double tap cannot open the next dossier', async ({ page }) => {
  await openBunker(page);
  await startGame(page, 4);
  await expect(page.locator('.pass')).toHaveCount(0);
  await page.waitForTimeout(GUARD);
  await swipeOver(page);
  await expect(page.locator('.bk-secret')).toHaveCount(0);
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
  await expect(page.locator('.bk-band__meta')).toHaveText('1 з 4');
  await expect(page.locator('.bk-secret')).toHaveCount(1);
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
  await expect(page.locator('.bk-band__meta')).toHaveText('2 з 4');
  await page.waitForTimeout(250);
  await expect(page.locator('.bk-secret')).toHaveCount(0);
});

test('deal: leaving the app hides the dossier; a second look is public; a reload never lands on an open dossier', async ({ page }) => {
  await openBunker(page);
  await startGame(page, 4);
  const first = await openDossier(page);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.locator('.bk-secret')).toHaveCount(0);
  await expect(page.getByText('Досьє сховано')).toBeVisible();
  await expect(page.getByText('Ще один погляд побачать усі.')).toBeVisible();
  expect((await page.locator('main').textContent()) ?? '').not.toContain(first[0]!);
  // «Глянути ще раз» is counted publicly.
  await page.waitForTimeout(GUARD);
  await page.getByRole('button', { name: 'Глянути ще раз' }).click();
  await expect(page.locator('.bk-secret')).toBeVisible();
  await passOn(page);
  // Player 2 opens the dossier; the page reloads with it open.
  await openDossier(page);
  await page.reload();
  await expect(page.locator('.game-tile--bunker')).toContainText('Незавершена гра');
  await page.locator('.game-tile--bunker').click();
  await page.getByRole('button', { name: 'Продовжити · роздача' }).click();
  await expect(page.locator('.bk-band__meta')).toHaveText('2 з 4');
  await expect(page.locator('.bk-secret')).toHaveCount(0);
  await expect(page.getByText('Досьє сховано')).toBeVisible();
  await passOn(page);
  await expect(page.locator('.bk-band__meta')).toHaveText('3 з 4');
});

test('back during the game asks before leaving', async ({ page }) => {
  await openBunker(page);
  await startGame(page, 4);
  await page.goBack();
  await expect(page.getByRole('alertdialog')).toContainText('Вийти з гри?');
  await page.getByRole('button', { name: 'Продовжити гру' }).click();
  await expect(page.locator('.bk-deal')).toBeVisible();
  await page.goBack();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Вийти в меню' }).click();
  await expect(page.getByRole('button', { name: 'Продовжити · роздача' })).toBeVisible();
});

test('turns: a reload in each sub-state resumes per the table, never in the picker after a commit', async ({ page }) => {
  test.setTimeout(120_000);
  await openBunker(page);
  await startGame(page, 4);
  await dealAll(page, 4);
  await playUntil(page, '.bk-pagerscreen');
  await dockPrimary(page).click(); // «Наступний раунд»: round 2 of the quick game
  await expect(page.locator('.bk-roundstart')).toBeVisible();
  await page.waitForTimeout(GUARD);
  await page.getByRole('button', { name: 'Почати коло' }).click();
  // Cover → reload → the same cover.
  await expect(page.getByText('Раунд 2 · твій хід')).toBeVisible();
  await page.reload();
  await page.locator('.game-tile--bunker').click();
  await page.getByRole('button', { name: 'Продовжити · раунд 2' }).click();
  await expect(page.getByText('Раунд 2 · твій хід')).toBeVisible();
  // The picker → reload → hidden (A′), nothing committed; reopening is counted.
  await page.waitForTimeout(GUARD);
  await page.locator('.reveal-pad').first().click();
  await expect(page.locator('.bk-picker')).toBeVisible();
  await page.reload();
  await page.locator('.game-tile--bunker').click();
  await page.getByRole('button', { name: 'Продовжити · раунд 2' }).click();
  await expect(page.locator('.bk-secret')).toHaveCount(0);
  await expect(page.getByText('Досьє сховано')).toBeVisible();
  await page.waitForTimeout(GUARD);
  await page.getByRole('button', { name: 'Відкрити знову' }).click();
  // Commit → reload → the public card, never the picker.
  await page.locator('.bk-pick').nth(0).click();
  await page.locator('.bk-pick').nth(1).click();
  await expect(page.locator('.bk-commit')).toHaveClass(/is-armed/);
  await page.locator('.bk-commit').click();
  await expect(page.locator('.bk-public')).toBeVisible();
  const label = await page.locator('.bk-public .bk-card__head').textContent();
  await page.reload();
  await page.locator('.game-tile--bunker').click();
  await page.getByRole('button', { name: 'Продовжити · раунд 2' }).click();
  await expect(page.locator('.bk-public .bk-card__head')).toHaveText(label!);
  await expect(page.locator('.bk-picker')).toHaveCount(0);
  // The reopened dossier shows on the public audit line of the next public screen.
  await playUntil(page, '.bk-vote');
  await expect(page.locator('.bk-audit')).toContainText('відкривали ще раз: 1');
});

test('vote: hand counts, a tie, defence, re-vote, the lot (kept across a reload), undo, exclusion', async ({ page }) => {
  test.setTimeout(120_000);
  await openBunker(page);
  await startGame(page, 4);
  await dealAll(page, 4);
  await playUntil(page, '.bk-pagerscreen');
  await dockPrimary(page).click();
  await playUntil(page, '.bk-vote');
  await expect(page.getByRole('heading', { name: 'Кого не беремо?' })).toBeVisible();
  await expect(page.getByText('У цьому раунді вибуває 1')).toBeVisible();
  await page.getByRole('button', { name: 'Рахую' }).click();
  await expect(page.locator('.bk-count__n')).toBeVisible();
  await expect(page.locator('.bk-cand').first()).toBeEnabled({ timeout: 6000 });
  // Two hands each for the first two: the app detects the tie.
  for (const i of [0, 1]) {
    await page.locator('.bk-cand').nth(i).click();
    await page.getByRole('button', { name: /^Більше рук/ }).click();
    await page.getByRole('button', { name: /^Більше рук/ }).click();
  }
  await expect(page.locator('.bk-exclude')).not.toHaveClass(/is-armed/);
  await page.getByRole('button', { name: 'Нічия' }).click();
  await expect(page.getByRole('heading', { name: 'Нічия' })).toBeVisible();
  await page.getByRole('button', { name: 'Захист' }).click();
  await page.getByRole('button', { name: 'Далі' }).click();
  await page.getByRole('button', { name: 'Далі' }).click();
  await page.getByRole('button', { name: 'Ще раз' }).click();
  // The re-vote is among the tied only; the same tie again → the lot.
  await expect(page.locator('.bk-cand')).toHaveCount(2);
  await page.getByRole('button', { name: 'Рахую' }).click();
  await expect(page.locator('.bk-cand').first()).toBeEnabled({ timeout: 6000 });
  await page.getByRole('button', { name: 'Нічия' }).click();
  await page.getByRole('dialog').locator('.bk-who').nth(0).click();
  await page.getByRole('dialog').locator('.bk-who').nth(1).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Далі' }).click();
  await expect(page.getByRole('heading', { name: 'Знову нічия' })).toBeVisible();
  await page.getByRole('button', { name: 'Тягнути жереб' }).click();
  const lot = (await page.locator('.bk-lot__k').textContent())!;
  expect(lot).toMatch(/^Жереб: №\s\d\d$/);
  await page.reload();
  await page.locator('.game-tile--bunker').click();
  await page.getByRole('button', { name: /^Продовжити/ }).click();
  await expect(page.locator('.bk-lot__k')).toHaveText(lot);
  // Exclusion, undo within 5 s, then for real.
  await expect(page.locator('.bk-exclude')).toHaveClass(/is-armed/);
  await page.locator('.bk-exclude').click();
  await confirmYes(page);
  await page.getByRole('button', { name: /^Скасувати · \d/ }).click();
  await expect(page.locator('.bk-lot__k')).toHaveText(lot);
  await expect(page.locator('.bk-exclude')).toHaveClass(/is-armed/);
  await page.locator('.bk-exclude').click();
  await confirmYes(page);
  await expect(page.locator('.bk-excluded--pending')).toHaveCount(0, { timeout: 8000 });
  await expect(page.getByText('Голосує й далі.')).toBeVisible();
  await expect(page.locator('.bk-excluded__who')).toContainText(lot.replace('Жереб: ', ''));
});

test('re-check is public, and «Гравець пішов» during a vote restarts it with fresh counts', async ({ page }) => {
  test.setTimeout(120_000);
  await openBunker(page);
  await startGame(page, 6);
  await dealAll(page, 6);
  await playUntil(page, '.bk-pagerscreen');
  // «Моє досьє» → «№ 03» → the cover → open → «Сховати»: counted on that dossier.
  await page.getByRole('button', { name: 'Моє досьє' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^№\s03/ }).click();
  await expect(page.getByText('Перевірка досьє').first()).toBeVisible();
  await page.waitForTimeout(GUARD);
  await page.locator('.reveal-pad').click();
  await expect(page.locator('.bk-secret')).toBeVisible();
  await expect(page.locator('.bk-hidebtn')).toHaveClass(/is-armed/);
  await page.locator('.bk-hidebtn').click();
  await expect(page.locator('.bk-secret')).toHaveCount(0);
  await expect(page.locator('.bk-audit')).toHaveText('Досьє № 03 відкривали ще раз: 1');
  // Round 2, then the vote; someone leaves during it.
  await dockPrimary(page).click();
  await playUntil(page, '.bk-vote');
  await expect(page.locator('.bk-audit')).toContainText('№ 03');
  await page.getByRole('button', { name: 'Рахую' }).click();
  await expect(page.locator('.bk-cand').first()).toBeEnabled({ timeout: 6000 });
  await page.locator('.bk-cand').nth(1).click();
  await page.getByRole('button', { name: /^Більше рук/ }).click();
  await page.getByRole('button', { name: 'Меню гри' }).click();
  await page.getByRole('button', { name: 'Гравець пішов' }).click();
  await page.getByRole('dialog').locator('.bk-who').nth(5).click();
  await confirmYes(page);
  // The vote restarts: «Рахую» again, one candidate fewer, no counts.
  await expect(page.getByRole('button', { name: 'Рахую' })).toBeVisible();
  await expect(page.locator('.bk-cand')).toHaveCount(5);
  await expect(page.locator('.bk-cand__hands')).toHaveCount(0);
});

test('16+: the setup and the briefing name it; an imported 16+ module asks before it plays', async ({ page }) => {
  await openBunker(page);
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await page.getByRole('button', { name: /^Модулі/ }).click();
  await page.getByRole('switch', { name: /^16\+/ }).check({ force: true });
  await page.getByRole('dialog').getByRole('button', { name: 'Готово' }).click();
  await expect(page.locator('.row', { hasText: 'Модулі' })).toContainText('Базовий + 16+');
  await page.getByRole('button', { name: 'Далі' }).click();
  await expect(page.locator('.bk-facts')).toContainText('Базовий + 16+');
  await page.goBack();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Вийти в меню' }).click();
  // Import a 16+ module from a file: it arrives switched off, and switching it on asks first.
  await page.getByRole('button', { name: 'Скинути' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Скинути' }).click();
  await page.getByRole('button', { name: /^Модулі/ }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Імпорт' }).click();
  const file = {
    format: 'shpyhun-bunker',
    version: 1,
    name: 'Нічна зміна',
    rating: '16',
    hobby: [{ t: 'Покер на сірники' }, { t: 'Нічні прогулянки' }],
  };
  await (await chooser).setFiles({ name: 'night.shpyhun-bunker.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  await expect(page.locator('.bk-mod', { hasText: 'Нічна зміна' })).toBeVisible();
  const sw = page.locator('.bk-mod', { hasText: 'Нічна зміна' }).getByRole('switch');
  await expect(sw).not.toBeChecked();
  // The import toast sits over the bottom rows for a few seconds; a forced tap would land on it.
  await expect(page.locator('.toasts *')).toHaveCount(0, { timeout: 10_000 });
  await sw.click({ force: true });
  await expect(page.getByRole('alertdialog')).toContainText('Увімкнути модуль 16+?');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Увімкнути' }).click();
  await expect(sw).toBeChecked();
});
