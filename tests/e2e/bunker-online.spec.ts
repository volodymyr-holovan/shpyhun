/**
 * Online «Бункер» on four phones (browser contexts) over a local fake relay (docs/concepts/09-bunker.md
 * §10.2, docs/concepts/12-redesign.md §7.4): create, join, deal, turns on each speaker's own phone, the
 * way back from a vote, a secret vote, a tie with the admin's lot, an exclusion taken back and opened,
 * the shared finale with its record; a reload never lands on an open dossier; a late joiner waits; a
 * silent speaker is skipped; a kick opens the dossier and restarts the vote.
 */
import { test, expect, type Browser, type Page, type TestInfo } from '@playwright/test';
import { redirectRelays, startRelay, type FakeRelay } from './relay';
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
const NAMES = ['Олена', 'Тарас', 'Іван', 'Марія'];

/** The room's door, from the menu. */
async function toOnline(page: Page): Promise<void> {
  await page.locator('.game-tile--bunker').click();
  await page.getByRole('button', { name: 'Грати з різних пристроїв' }).click();
}

async function phone(browser: Browser, info: TestInfo): Promise<Page> {
  const { use } = info.project as unknown as { use: Record<string, unknown> };
  // The production CSP lists only the public relays; the test points the sockets at the local fake.
  const context = await browser.newContext({ ...use, bypassCSP: true, serviceWorkers: 'block' });
  await redirectRelays(context, relay.port);
  const page = await context.newPage();
  await page.goto('/');
  await toOnline(page);
  await expect(page.locator('#online-code')).toBeVisible();
  return page;
}

async function create(browser: Browser, info: TestInfo, name: string): Promise<{ page: Page; code: string }> {
  const page = await phone(browser, info);
  await page.locator('#online-name').fill(name);
  await page.getByRole('button', { name: 'Створити кімнату' }).click();
  const hero = page.locator('.online-code-hero');
  await expect(hero).toHaveText(/^(?=.*[A-Z])[0-9A-Z]{5}$/, SLOW);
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
 * has opened and goes to whatever is under the finger then («Сховати» or «Відкрити всім» sits where the
 * pad was). It must not act.
 */
async function open(page: Page): Promise<void> {
  await expect(page.locator('.reveal-pad')).toHaveAttribute('aria-disabled', 'false', SLOW);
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
  await expect(page.locator('.bk-dossier')).toBeVisible();
}

/** Look at the own dossier once: open it, read it, «Сховати». */
async function look(page: Page): Promise<string[]> {
  await open(page);
  const cards = await page.locator('.bk-dossier').locator('.bk-prof, .bk-body-line, dd').allTextContents();
  expect(cards).toHaveLength(6);
  await expect(page.locator('.bk-hidebtn')).toHaveClass(/is-armed/);
  await page.locator('.bk-hidebtn').click();
  await expect(page.locator('.bk-dossier')).toHaveCount(0);
  return cards;
}

/** Nothing of the other seats' hidden cards is anywhere in this phone's document. */
async function expectNoLeak(page: Page, me: number, dossiers: string[][], shown: Set<string>): Promise<void> {
  const html = await page.evaluate(() => document.documentElement.outerHTML);
  dossiers.forEach((d, seat) => {
    if (seat !== me) d.forEach((text, c) => expect(shown.has(`${seat}/${c}`) || !html.includes(text), `seat ${seat + 1}, card ${c} on phone ${me + 1}`).toBe(true));
  });
}

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name }).first();

/** Tap a scene button once it takes taps. */
async function tap(page: Page, name: string | RegExp): Promise<void> {
  await expect(button(page, name)).toHaveClass(/is-armed/, SLOW);
  await button(page, name).click();
}

/** An item of the admin's ⋯ menu. */
async function fromMenu(page: Page, item: string, yes?: string): Promise<void> {
  await button(page, 'Меню гри').click();
  // The code is at hand during a game too.
  await expect(page.getByRole('dialog').locator('.online-code-hero')).toHaveText(/^[0-9A-Z]{5}$/);
  await page.getByRole('dialog').getByRole('button', { name: item }).click();
  if (!yes) return;
  await page.waitForTimeout(400);
  await page.getByRole('alertdialog').getByRole('button', { name: yes }).click();
}

/** Briefing and deal on every phone; returns the dossiers in seat order. */
async function deal(phones: Page[]): Promise<string[][]> {
  const a = phones[0]!;
  await tap(a, 'Почати гру');
  for (const p of phones) await expect(p.locator('.bk-briefing')).toBeVisible(SLOW);
  await tap(a, 'Роздати досьє');
  const dossiers: string[][] = [];
  for (const [i, p] of phones.entries()) {
    dossiers.push(await look(p));
    if (i < phones.length - 1) await expect(a.locator('.play')).toContainText(i ? `Подивилися ${i + 1} із ${phones.length}` : 'Ще дивляться', SLOW);
  }
  // Everyone has looked: round 1 starts by itself.
  for (const p of phones) await expect(p.locator('.bk-roundstart')).toBeVisible(SLOW);
  return dossiers;
}

const cand = (page: Page, seat: number) => page.locator('.bk-cand', { hasText: NAMES[seat]! });

/** A vote on one phone. */
async function cast(page: Page, target: number): Promise<void> {
  await expect(page.locator('.bk-ballot')).toBeVisible(SLOW);
  await cand(page, target).click();
  await expect(cand(page, target)).toHaveAttribute('aria-checked', 'true');
}

const voted = (page: Page, n: number, total: number) => expect(page.locator('.bk-voted')).toContainText(`Проголосували ${n} із ${total}.`, SLOW);

/** Round 1: each speaker ends their own turn with «Готово». */
async function round1(phones: Page[], dossiers: string[][]): Promise<void> {
  await tap(phones[0]!, 'Почати коло');
  for (let seat = 0; seat < phones.length; seat++) {
    // The same public card on every phone.
    for (const p of phones) await expect(p.locator('.bk-open__who')).toHaveText(NAMES[seat]!, SLOW);
    await expect(phones[seat]!.locator('.bk-open__value')).toHaveText(dossiers[seat]![0]!);
    await tap(phones[seat]!, 'Готово');
  }
  for (const p of phones) await expect(p.locator('.bk-talk')).toBeVisible(SLOW);
}

/** The speaker opens the first two closed cards. */
async function reveal(p: Page): Promise<void> {
  await p.locator('.bk-pick').nth(0).click();
  await expect(p.locator('.bk-commit')).not.toHaveClass(/is-armed/);
  await p.locator('.bk-pick').nth(1).click();
  await expect(p.locator('.bk-commit')).toHaveClass(/is-armed/);
  await p.locator('.bk-commit').click();
  await expect(p.locator('.bk-dossier')).toHaveCount(0);
}

test('online: a whole game with a secret vote, a tie, the lot and the shared finale', async ({ browser }, info) => {
  test.setTimeout(420_000);
  const { phones, code } = await room(browser, info);
  const [a, b, c, d] = phones as [Page, Page, Page, Page];
  // Only the admin leads; the secret ballot is the default everyone sees.
  await expect(b.getByRole('button', { name: 'Почати гру' })).toHaveCount(0);
  await expect(b.locator('.says')).toContainText('Голосуємо таємно', SLOW);

  const dossiers = await deal(phones);
  const shown = new Set<string>();
  for (const [i, p] of phones.entries()) await expectNoLeak(p, i, dossiers, shown);

  await round1(phones, dossiers);
  dossiers.forEach((_, s) => shown.add(`${s}/0`));
  for (const [i, p] of phones.entries()) await expectNoLeak(p, i, dossiers, shown);

  // A late joiner waits for the next game and is no part of this one.
  const late = await join(browser, info, code, 'Петро');
  await expect(late.getByText('Твоє досьє буде в наступній грі.')).toBeVisible(SLOW);
  await expect(late.locator('.reveal-pad')).toHaveCount(0);

  // Round 2: the picker opens only on the speaker's phone; two cards each in the quick game.
  await tap(a, 'Наступний раунд');
  await tap(a, 'Почати коло');
  for (const seat of [1, 2, 3, 0]) {
    const p = phones[seat]!;
    await expect(p.getByText('Твій хід')).toBeVisible(SLOW);
    const other = phones[(seat + 1) % 4]!;
    await expect(other.locator('.bk-status')).toHaveText(`${NAMES[seat]} обирає, що відкрити`, SLOW);
    await expect(other.locator('.reveal-pad')).toHaveCount(0);
    await open(p);
    if (seat === 1) {
      // A reload in the open picker comes back to the cover, with nothing revealed.
      await p.reload();
      await toOnline(p);
      await expect(p.locator('.bk-dossier')).toHaveCount(0);
      await button(p, /^Повернутися в кімнату/).click();
      await expect(p.getByText('Твій хід')).toBeVisible(SLOW);
      await expect(p.locator('.bk-dossier')).toHaveCount(0);
      await expectNoLeak(p, seat, dossiers, shown);
      await open(p);
    }
    await reveal(p);
    for (const x of phones) await expect(x.locator('.bk-public')).toContainText(dossiers[seat]![2]!, SLOW);
    shown.add(`${seat}/1`).add(`${seat}/2`);
    await expectNoLeak(other, (seat + 1) % 4, dossiers, shown);
    await tap(p, 'Готово');
  }

  // «Моє досьє» on one's own phone, then what is open.
  await tap(c, 'Моє досьє');
  expect(await look(c)).toEqual(dossiers[2]);
  await tap(c, 'Що відкрито');
  await expect(c.locator('.bk-board')).toContainText(dossiers[0]![2]!);
  await expect(c.locator('.bk-board')).not.toContainText(dossiers[0]![5]!);
  await c.keyboard.press('Escape');

  // Opened too early: back to the discussion, and the votes cast are gone.
  await tap(a, 'Голосуємо');
  await cast(b, 3);
  await voted(a, 1, 4);
  await expect(b.getByRole('button', { name: 'Меню гри' })).toHaveCount(0);
  await fromMenu(a, 'Ще поговоримо');
  for (const p of phones) await expect(p.locator('.bk-talk')).toBeVisible(SLOW);

  // The vote: a tie, a word each, the same tie again, then the lot.
  await tap(a, 'Голосуємо');
  const tieVote = async () => {
    await voted(a, 0, 4);
    await cast(a, 2);
    await voted(a, 1, 4);
    await cast(b, 2);
    await cast(c, 1);
    await cast(d, 1);
    await voted(a, 4, 4);
    // Secret: nobody sees who voted for whom, only that it happened.
    for (const p of phones) await expect(p.locator('.bk-by')).toHaveCount(0);
    await tap(a, 'Рахуємо голоси');
  };
  await tieVote();
  for (const p of phones) await expect(p.getByRole('heading', { name: 'Порівну' })).toBeVisible(SLOW);
  await tap(a, 'Дати слово');
  for (const p of phones) await expect(p.locator('.bk-name__who')).toHaveText(NAMES[1]!, SLOW);
  await tap(a, `Далі ${NAMES[2]}`);
  await expect(b.locator('.bk-name__who')).toHaveText(NAMES[2]!, SLOW);
  await tap(a, 'Голосуємо ще раз');
  await expect(b.locator('.bk-cand')).toHaveCount(2, SLOW);
  await tieVote();
  await expect(a.getByRole('heading', { name: 'Знову порівну' })).toBeVisible(SLOW);
  await tap(a, 'Тягнути жереб');
  const lots: string[] = [];
  for (const p of phones) {
    await expect(p.getByText('Так випав жереб.')).toBeVisible(SLOW);
    lots.push((await p.locator('.bk-name__who').textContent()) ?? '');
  }
  expect(new Set(lots).size).toBe(1);
  const gone = NAMES.indexOf(lots[0]!);
  expect([1, 2]).toContain(gone);

  // Named at once: only the admin can open the dossier, and until then nothing is shown. A lot stands.
  for (const p of phones) await expect(p.locator('.bk-name__foot')).toHaveText('вибуває', SLOW);
  for (const p of phones) await expect(p.getByRole('button', { name: 'Скасувати' })).toHaveCount(0);
  await expect(b.getByRole('button', { name: 'Відкрити досьє' })).toHaveCount(0);
  for (const [i, p] of phones.entries()) await expectNoLeak(p, i, dossiers, shown);
  await tap(a, 'Відкрити досьє');
  for (const p of phones) await expect(p.locator('.bk-opened')).toContainText(dossiers[gone]![5]!, SLOW);
  dossiers[gone]!.forEach((_, k) => shown.add(`${gone}/${k}`));
  for (const [i, p] of phones.entries()) await expectNoLeak(p, i, dossiers, shown);

  // Straight to the finale: it goes step by step together, the last cards one seat at a time.
  await fromMenu(a, 'Одразу до фіналу', 'До фіналу');
  for (const p of phones) await expect(p.getByRole('heading', { name: 'У бункері' })).toBeVisible(SLOW);
  const ins = [0, 1, 2, 3].filter((s) => s !== gone);
  for (const seat of ins) {
    for (const [i, p] of phones.entries()) await expectNoLeak(p, i, dossiers, shown);
    await tap(a, `Далі ${NAMES[seat]}`);
    for (const p of phones) await expect(p.locator('.bk-open')).toContainText(dossiers[seat]![5]!, SLOW);
    dossiers[seat]!.forEach((_, k) => shown.add(`${seat}/${k}`));
  }
  // The threats: a survivor takes one on from their own phone, the admin writes down «Ніхто».
  await tap(a, 'До загроз');
  for (const p of phones) await expect(p.locator('.band__meta')).toContainText('Загроза 1 із 2', SLOW);
  await expect(phones[gone]!.getByRole('button', { name: 'Беруся' })).toHaveCount(0);
  await tap(d, 'Беруся');
  for (const p of phones) await expect(p.locator('.bk-cand.is-on')).toContainText(NAMES[3]!, SLOW);
  await tap(d, 'Передумати');
  for (const p of phones) await expect(p.locator('.bk-cand.is-on')).toHaveCount(0, SLOW);
  await tap(d, 'Беруся');
  for (const p of phones) await expect(p.locator('.bk-cand.is-on')).toContainText(NAMES[3]!, SLOW);
  await tap(a, 'Далі');
  for (const p of phones) await expect(p.locator('.band__meta')).toContainText('Загроза 2 із 2', SLOW);
  await a.locator('.bk-cand', { hasText: 'Ніхто' }).click();
  for (const p of phones) await expect(p.locator('.bk-cand.is-on')).toHaveText('Ніхто', SLOW);
  await tap(a, 'Що було далі');
  for (const p of phones) {
    await expect(p.getByRole('heading', { name: 'Як вам там жилося?' })).toBeVisible(SLOW);
    await expect(p.locator('.bk-story li').nth(0)).toContainText(`Береться ${NAMES[3]}`);
    await expect(p.locator('.bk-story li').nth(1)).toContainText('Ніхто не взявся.');
  }

  // «Ще гра»: the late joiner is dealt in.
  await tap(a, 'Ще гра');
  await expect(late.locator('.bk-briefing')).toBeVisible(SLOW);
  await expect(late.locator('.bk-places')).toHaveText('Місць 2, а вас 5.');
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
  await expect(a.locator('.bk-status')).toHaveText('Тарас обирає, що відкрити', SLOW);
  const id = await b.evaluate(() => (window as unknown as { __clientId: string }).__clientId);
  relay.mute(id, true);
  await fromMenu(a, 'Пропустити хід', 'Пропустити хід');
  await expect(c.getByText('Твій хід')).toBeVisible(SLOW);
  for (const seat of [2, 3, 0]) {
    const p = phones[seat]!;
    await open(p);
    await reveal(p);
    await tap(p, 'Готово');
  }
  await tap(a, 'Голосуємо');
  await cast(c, 0);
  await voted(a, 1, 4);

  // The admin removes him: out as «left», a fresh ballot among the rest.
  await button(a, 'Меню гри').click();
  await a.locator('.people__btn', { hasText: 'Тарас' }).click();
  await a.getByRole('button', { name: 'Вилучити з кімнати' }).click();
  await a.waitForTimeout(400);
  await a.getByRole('alertdialog').getByRole('button', { name: 'Вилучити з кімнати' }).click();
  for (const p of [a, c, d]) {
    await expect(p.locator('.bk-cand')).toHaveCount(3, SLOW);
    await expect(p.locator('.bk-cand.is-on')).toHaveCount(0);
  }
  await voted(a, 0, 3);
  await tap(d, 'Що відкрито');
  await expect(d.locator('.bk-board')).toContainText('Не грає із 2-го раунду');
  await expect(d.locator('.bk-board')).toContainText(dossiers[1]![5]!);
  for (const p of phones) await p.context().close();
});
