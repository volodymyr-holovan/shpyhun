/**
 * Online «Бункер» on four phones (browser contexts) over a local fake relay (docs/concepts/09-bunker.md
 * §10.2): create, join, deal, turns on each speaker's own phone, a secret vote, a tie with the admin's
 * lot, the exclusion and the shared finale; a reload never lands on an open dossier; a late joiner
 * waits; a silent speaker is skipped; a kick opens the dossier and restarts the vote.
 */
import { test, expect, type Browser, type Page, type TestInfo } from '@playwright/test';
import { redirectRelays, startRelay, type FakeRelay } from './relay';

let relay: FakeRelay;
test.beforeAll(async () => {
  relay = await startRelay();
});
test.afterAll(async () => {
  await relay.close();
});

const SLOW = { timeout: 30_000 };
const NAMES = ['Олена', 'Тарас', 'Іван', 'Марія'];

async function phone(browser: Browser, info: TestInfo): Promise<Page> {
  const { use } = info.project as unknown as { use: Record<string, unknown> };
  // The production CSP lists only the public relays; the test points the sockets at the local fake.
  const context = await browser.newContext({ ...use, bypassCSP: true, serviceWorkers: 'block' });
  await redirectRelays(context, relay.port);
  const page = await context.newPage();
  await page.goto('/');
  await page.locator('.game-tile--bunker').click();
  await page.getByRole('button', { name: 'Грати онлайн' }).click();
  await expect(page.locator('#online-code')).toBeVisible();
  return page;
}

async function create(browser: Browser, info: TestInfo, name: string): Promise<{ page: Page; code: string }> {
  const page = await phone(browser, info);
  await page.locator('#online-name').fill(name);
  await page.getByRole('button', { name: 'Створити кімнату' }).click();
  const hero = page.locator('.online-code-hero');
  await expect(hero).toHaveText(/^\d{4}-\d{4}-\d{4}$/, SLOW);
  return { page, code: ((await hero.textContent()) ?? '').trim() };
}

async function join(browser: Browser, info: TestInfo, code: string, name: string): Promise<Page> {
  const page = await phone(browser, info);
  await page.locator('#online-name').fill(name);
  await page.locator('#online-code').fill(code);
  await page.getByRole('button', { name: 'Приєднатися' }).click();
  return page;
}

/** A room with four players in seat order: the admin first, the others one by one. */
async function room(browser: Browser, info: TestInfo): Promise<{ phones: Page[]; code: string }> {
  const a = await create(browser, info, NAMES[0]!);
  const phones = [a.page];
  for (const name of NAMES.slice(1)) {
    const p = await join(browser, info, a.code, name);
    phones.push(p);
    await expect(a.page.locator('.people__row', { hasText: name })).toBeVisible(SLOW);
    await expect(p.locator('.people__row')).toHaveCount(phones.length, SLOW);
  }
  return { phones, code: a.code };
}

/**
 * Open the dossier with a touchscreen tap, in one step in the page: the click arrives after the card
 * has opened and goes to whatever is under the finger then («Сховати» or «Розкрити» sits where the
 * pad was). It must not act.
 */
async function open(page: Page): Promise<void> {
  await expect(page.locator('.reveal-pad')).toBeVisible(SLOW);
  await page.waitForTimeout(520); // the hand-over guard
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
  await expect(page.locator('.bk-secret')).toBeVisible();
}

/** Look at the own dossier once: «Показати», read it, «Сховати». */
async function look(page: Page): Promise<string[]> {
  await open(page);
  const rows = await page.locator('.bk-secret .bk-row__value').allTextContents();
  expect(rows).toHaveLength(6);
  await expect(page.locator('.bk-hidebtn')).toHaveClass(/is-armed/);
  await page.locator('.bk-hidebtn').click();
  await expect(page.locator('.bk-secret')).toHaveCount(0);
  return rows;
}

/** Nothing of the other seats' hidden traits is anywhere in this phone's document. */
async function expectNoLeak(page: Page, me: number, dossiers: string[][], shown: Set<string>): Promise<void> {
  const html = await page.evaluate(() => document.documentElement.outerHTML);
  dossiers.forEach((d, seat) => {
    if (seat !== me) d.forEach((text, c) => expect(shown.has(`${seat}/${c}`) || !html.includes(text), `seat ${seat + 1}, trait ${c} on phone ${me + 1}`).toBe(true));
  });
}

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name }).first();

/** Tap a scene button once the scene is past its double-tap guard. */
async function tap(page: Page, name: string | RegExp): Promise<void> {
  await expect(button(page, name)).toBeVisible(SLOW);
  await page.waitForTimeout(500);
  await button(page, name).click();
}

/** Briefing and deal on every phone; returns the dossiers in seat order. */
async function deal(phones: Page[]): Promise<string[][]> {
  const a = phones[0]!;
  await tap(a, /^Далі/);
  for (const p of phones) await expect(p.locator('.bk-briefing')).toBeVisible(SLOW);
  await tap(a, 'Роздати досьє');
  const dossiers: string[][] = [];
  for (const [i, p] of phones.entries()) {
    dossiers.push(await look(p));
    if (i < phones.length - 1) await expect(a.getByText(`Досьє подивилися: ${i + 1}/${phones.length}`)).toBeVisible(SLOW);
  }
  // Everyone has looked: round 1 starts by itself.
  for (const p of phones) await expect(p.locator('.bk-roundstart')).toBeVisible(SLOW);
  return dossiers;
}

const seatLabel = (seat: number) => `№ ${String(seat + 1).padStart(2, '0')}`;

/** A vote on one phone. */
async function cast(page: Page, target: number): Promise<void> {
  await expect(page.locator('.bko-vote')).toBeVisible(SLOW);
  await page.locator('.bk-cand', { hasText: seatLabel(target) }).click();
  await expect(page.locator('.bk-cand.is-on', { hasText: seatLabel(target) })).toBeVisible();
}

/** Round 1: each speaker ends their own turn with «Готово». */
async function round1(phones: Page[], dossiers: string[][]): Promise<void> {
  const a = phones[0]!;
  await tap(a, 'Почати коло');
  for (let seat = 0; seat < phones.length; seat++) {
    // The same public card on every phone.
    for (const p of phones) await expect(p.locator('.bk-public .bk-card__head')).toContainText(seatLabel(seat), SLOW);
    await expect(phones[seat]!.locator('.bk-public__hero')).toHaveText(dossiers[seat]![0]!);
    await tap(phones[seat]!, 'Готово');
  }
  for (const p of phones) await expect(p.locator('.bk-pagerscreen')).toBeVisible(SLOW);
}

test('online: a whole game with a secret vote, a tie, the lot and the shared finale', async ({ browser }, info) => {
  test.setTimeout(420_000);
  const { phones, code } = await room(browser, info);
  const [a, b, c, d] = phones as [Page, Page, Page, Page];
  // Only the admin leads; the secret ballot is the default everyone sees.
  await expect(b.getByRole('button', { name: /^Далі/ })).toHaveCount(0);
  await expect(b.getByText('таємне голосування')).toBeVisible(SLOW);

  const dossiers = await deal(phones);
  const shown = new Set<string>();
  for (const [i, p] of phones.entries()) await expectNoLeak(p, i, dossiers, shown);

  await round1(phones, dossiers);
  dossiers.forEach((_, s) => shown.add(`${s}/0`));
  for (const [i, p] of phones.entries()) await expectNoLeak(p, i, dossiers, shown);

  // A late joiner waits for the next game and is no part of this one.
  const late = await join(browser, info, code, 'Петро');
  await expect(late.getByText('Твоє досьє — у наступній грі.')).toBeVisible(SLOW);
  await expect(late.locator('.reveal-pad')).toHaveCount(0);

  // Round 2: the picker opens only on the speaker's phone; two traits each in the quick game.
  await tap(a, 'Наступний раунд');
  await tap(a, 'Почати коло');
  for (const seat of [1, 2, 3, 0]) {
    const p = phones[seat]!;
    await expect(p.getByText('Раунд 2 · твій хід')).toBeVisible(SLOW);
    const other = phones[(seat + 1) % 4]!;
    await expect(other.getByText(`${NAMES[seat]} обирає, що розкрити`)).toBeVisible(SLOW);
    await expect(other.locator('.reveal-pad')).toHaveCount(0);
    await open(p);
    if (seat === 1) {
      // A reload in the open picker comes back to the cover, with nothing revealed.
      await p.reload();
      await p.locator('.game-tile--bunker').click();
      await p.getByRole('button', { name: 'Грати онлайн' }).click();
      await expect(p.locator('.bk-secret')).toHaveCount(0);
      await button(p, /^Повернутися в кімнату/).click();
      await expect(p.getByText('Раунд 2 · твій хід')).toBeVisible(SLOW);
      await expect(p.locator('.bk-secret')).toHaveCount(0);
      await expectNoLeak(p, seat, dossiers, shown);
      await open(p);
    }
    await p.locator('.bk-pick').nth(0).click();
    await expect(p.locator('.bk-commit')).not.toHaveClass(/is-armed/);
    await p.locator('.bk-pick').nth(1).click();
    await expect(p.locator('.bk-commit')).toHaveClass(/is-armed/);
    await p.locator('.bk-commit').click();
    await expect(p.locator('.bk-secret')).toHaveCount(0);
    for (const x of phones) await expect(x.locator('.bk-public')).toContainText(dossiers[seat]![2]!, SLOW);
    shown.add(`${seat}/1`).add(`${seat}/2`);
    await expectNoLeak(other, (seat + 1) % 4, dossiers, shown);
    await tap(p, 'Готово');
  }

  // «Моє досьє» on one's own phone, then the board.
  await tap(c, 'Моє досьє');
  expect(await look(c)).toEqual(dossiers[2]);
  await tap(c, 'Дошка');
  await expect(c.locator('.bk-board')).toContainText(dossiers[0]![2]!);
  await expect(c.locator('.bk-board')).not.toContainText(dossiers[0]![5]!);
  await c.keyboard.press('Escape');

  // The vote: a tie, the defences, the same tie again, then the lot.
  await tap(a, 'Голосування');
  const tieVote = async () => {
    await cast(a, 2);
    await expect(a.getByText('Проголосували: 1/4')).toBeVisible(SLOW);
    await cast(b, 1 + 1);
    await cast(c, 1);
    await cast(d, 1);
    await expect(a.getByText('Проголосували: 4/4')).toBeVisible(SLOW);
    // Secret: nobody sees who voted for whom, only that it happened.
    for (const p of phones) await expect(p.locator('.bk-cand__by')).toHaveCount(0);
    await tap(a, 'Закрити голосування');
  };
  await tieVote();
  for (const p of phones) await expect(p.getByRole('heading', { name: 'Нічия' })).toBeVisible(SLOW);
  await tap(a, 'Захист');
  for (const p of phones) await expect(p.getByText('Захист · 1 з 2')).toBeVisible(SLOW);
  await tap(a, 'Далі');
  await expect(b.getByText('Захист · 2 з 2')).toBeVisible(SLOW);
  await tap(a, 'Ще раз');
  await expect(b.locator('.bk-cand')).toHaveCount(2, SLOW);
  await tieVote();
  await tap(a, 'Тягнути жереб');
  const lots: string[] = [];
  for (const p of phones) {
    await expect(p.locator('.bk-lot__k')).toBeVisible(SLOW);
    lots.push(((await p.locator('.bk-lot__k').textContent()) ?? '').replace(/\u00a0/g, ' '));
  }
  expect(new Set(lots).size).toBe(1);
  const gone = lots[0]!.includes(seatLabel(1)) ? 1 : 2;

  // The exclusion: the undo window, then the whole dossier on every phone.
  await expect(a.locator('.bk-exclude')).toHaveClass(/is-armed/);
  await a.locator('.bk-exclude').click();
  await a.waitForTimeout(400);
  await a.getByRole('alertdialog').getByRole('button', { name: 'Так' }).click();
  for (const p of phones) await expect(p.locator('.bk-excluded--pending')).toBeVisible(SLOW);
  await expect(b.getByRole('button', { name: /Скасувати/ })).toHaveCount(0);
  for (const p of phones) await expect(p.locator('.bk-opencard')).toContainText(dossiers[gone]![5]!, SLOW);
  dossiers[gone]!.forEach((_, k) => shown.add(`${gone}/${k}`));
  for (const [i, p] of phones.entries()) await expectNoLeak(p, i, dossiers, shown);

  // «Завершити зараз»: the finale goes step by step together, the last traits one seat at a time.
  await tap(a, 'Керування грою');
  await a.getByRole('button', { name: 'Завершити зараз' }).click();
  await a.waitForTimeout(400);
  await a.getByRole('alertdialog').getByRole('button', { name: 'До фіналу' }).click();
  for (const p of phones) await expect(p.getByRole('heading', { name: 'У бункері' })).toBeVisible(SLOW);
  const ins = [0, 1, 2, 3].filter((s) => s !== gone);
  for (const seat of ins) {
    for (const [i, p] of phones.entries()) await expectNoLeak(p, i, dossiers, shown);
    await tap(a, 'Далі');
    for (const p of phones) await expect(p.locator('.bk-finalcard')).toContainText(dossiers[seat]![5]!, SLOW);
    dossiers[seat]!.forEach((_, k) => shown.add(`${seat}/${k}`));
  }
  for (const k of [1, 2]) {
    await tap(a, 'Далі');
    for (const p of phones) await expect(p.getByText(`Загроза · ${k}/2`)).toBeVisible(SLOW);
  }
  await expect(c.getByText('Хто в бункері з цим упорається?')).toBeVisible();
  await tap(a, 'Далі');
  for (const p of phones) await expect(p.getByText('Вижили? Розкажіть.')).toBeVisible(SLOW);
  await tap(a, 'Далі');
  for (const p of phones) await expect(p.getByText('Розкажіть, як вам жилося під землею.')).toBeVisible(SLOW);

  // «Ще гра»: the late joiner is dealt in.
  await tap(a, 'Ще гра');
  await expect(late.locator('.bk-briefing')).toBeVisible(SLOW);
  await expect(late.locator('.bk-places')).toHaveAttribute('aria-label', 'Місць: 2 · у грі: 5');
  for (const p of [...phones, late]) await p.context().close();
});

test('online: a silent speaker is skipped, a removed player opens and the vote restarts', async ({ browser }, info) => {
  test.setTimeout(300_000);
  const { phones } = await room(browser, info);
  const [a, b, c, d] = phones as [Page, Page, Page, Page];
  const dossiers = await deal(phones);
  await round1(phones, dossiers);
  await tap(a, 'Наступний раунд');
  await tap(a, 'Почати коло');

  // Тарас loses the network in his turn: the admin passes it on, with a confirmation.
  await expect(a.getByText('Тарас обирає, що розкрити')).toBeVisible(SLOW);
  const id = await b.evaluate(() => (window as unknown as { __clientId: string }).__clientId);
  relay.mute(id, true);
  await tap(a, 'Пропустити хід');
  await a.waitForTimeout(400);
  await a.getByRole('alertdialog').getByRole('button', { name: 'Пропустити' }).click();
  await expect(c.getByText('Раунд 2 · твій хід')).toBeVisible(SLOW);
  for (const seat of [2, 3, 0]) {
    const p = phones[seat]!;
    await open(p);
    await p.locator('.bk-pick').nth(0).click();
    await p.locator('.bk-pick').nth(1).click();
    await expect(p.locator('.bk-commit')).toHaveClass(/is-armed/);
    await p.locator('.bk-commit').click();
    await tap(p, 'Готово');
  }
  await tap(a, 'Голосування');
  await cast(c, 0);
  await expect(a.getByText('Проголосували: 1/4')).toBeVisible(SLOW);

  // The admin removes him: out as «left», a fresh ballot among the rest.
  await tap(a, 'Керування грою');
  await a.locator('.people__btn', { hasText: 'Тарас' }).click();
  await a.getByRole('button', { name: 'Вилучити з кімнати' }).click();
  await a.getByRole('alertdialog').getByRole('button', { name: 'Вилучити з кімнати' }).click();
  for (const p of [a, c, d]) {
    await expect(p.locator('.bk-cand')).toHaveCount(3, SLOW);
    await expect(p.locator('.bk-cand.is-on')).toHaveCount(0);
  }
  await expect(a.getByText('Проголосували: 0/3')).toBeVisible(SLOW);
  await tap(d, 'Дошка');
  await expect(d.locator('.bk-board')).toContainText('поза грою · раунд 2');
  await expect(d.locator('.bk-board')).toContainText(dossiers[1]![5]!);
  for (const p of phones) await p.context().close();
});
