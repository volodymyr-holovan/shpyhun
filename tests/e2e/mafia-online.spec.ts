/**
 * Online «Мафія», stages M0–M1, on five phones (browser contexts) over the local fake relay:
 * create, join, deal, each phone looks at its own card (and only its own), the day, a nomination,
 * the secret vote, the elimination; a late joiner asks and the admin lets it in as a spectator.
 */
import { test, expect, type Browser, type Page } from '@playwright/test';
import { redirectRelays, startRelay, type FakeRelay } from './relay';

let relay: FakeRelay;
test.beforeAll(async () => {
  relay = await startRelay();
});
test.afterAll(async () => {
  await relay.close();
});

const SLOW = { timeout: 30_000 };
const ROLE_NAMES = ['Мирний житель', 'Мафія', 'Лікар', 'Комісар'];

async function phone(browser: Browser, project: { use: Record<string, unknown> }, name: string): Promise<Page> {
  const context = await browser.newContext({ ...project.use, bypassCSP: true, serviceWorkers: 'block' });
  await redirectRelays(context, relay.port);
  const page = await context.newPage();
  await page.goto('/');
  await page.locator('.game-tile--mafia').click();
  await page.getByRole('button', { name: 'Грати онлайн' }).click();
  await expect(page.locator('#online-code')).toBeVisible();
  await page.locator('#online-name').fill(name);
  return page;
}

async function join(page: Page, code: string): Promise<void> {
  await page.locator('#online-code').fill(code);
  await page.getByRole('button', { name: 'Приєднатися' }).click();
}

/** Look at the own card once: «Показати», read it, «Сховати». Returns the role name. */
async function look(page: Page): Promise<string> {
  await page.waitForTimeout(400); // the opening guard
  // A touchscreen tap in one step: the click lands after the card opened, on whatever is under the
  // finger then («Сховати» sits where the pad was). It must not hide the card.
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
  const title = page.locator('.mcard:not(.mcard--cover) .mcard__name');
  await expect(title).toBeVisible();
  const text = ((await title.textContent()) ?? '').trim();
  // Only one card on the page: this phone's own.
  await expect(page.locator('.mcard:not(.mcard--cover)')).toHaveCount(1);
  await expect(page.locator('.online__hide')).toHaveClass(/is-armed/);
  await page.getByRole('button', { name: 'Сховати' }).click();
  await expect(page.locator('.mcard:not(.mcard--cover)')).toHaveCount(0);
  return text;
}

test('online Mafia: lobby, deal, day, nomination, secret vote, elimination, late join', async ({ browser }, info) => {
  test.setTimeout(240_000);
  const project = info.project as unknown as { use: Record<string, unknown> };
  const names = ['Олена', 'Тарас', 'Іван', 'Петро', 'Оксана'];

  const a = await phone(browser, project, names[0]!);
  await a.getByRole('button', { name: 'Створити кімнату' }).click();
  const hero = a.locator('.online-code-hero');
  await expect(hero).toHaveText(/^\d{4}-\d{4}-\d{4}$/, SLOW);
  const code = ((await hero.textContent()) ?? '').trim();
  // The lobby shows the lineup for the current member count.
  await expect(a.getByText('Ролі в грі')).toBeVisible();

  const others: Page[] = [];
  for (const n of names.slice(1)) {
    const p = await phone(browser, project, n);
    await join(p, code);
    others.push(p);
  }
  const phones = [a, ...others];
  await expect(a.locator('.people__row')).toHaveCount(5, SLOW);
  for (const n of names) await expect(a.locator('.people__row', { hasText: n })).toBeVisible(SLOW);
  await expect(others[0]!.getByRole('button', { name: /Роздати ролі/ })).toHaveCount(0);

  // Deal: each phone looks at its own card; no pass button anywhere.
  await a.getByRole('button', { name: /Роздати ролі/ }).click();
  const roles: string[] = [];
  for (const [i, p] of phones.entries()) {
    await expect(p.locator('.reveal-pad')).toBeVisible(SLOW);
    await expect(p.locator('.pass')).toHaveCount(0);
    roles.push(await look(p));
    if (i < phones.length - 1) await expect(a.getByText(`Ролі подивилися: ${i + 1}/5`)).toBeVisible(SLOW);
  }
  expect(roles.every((r) => ROLE_NAMES.includes(r))).toBe(true);
  expect(roles.filter((r) => r === 'Мафія')).toHaveLength(1);

  // Everyone looked: Day 1 starts by itself. No living player's role is on any screen.
  for (const p of phones) await expect(p.getByText('Кандидати')).toBeVisible(SLOW);
  for (const p of phones) for (const r of ROLE_NAMES) await expect(p.locator('.mg-dead__role', { hasText: r })).toHaveCount(0);

  // A late joiner asks; the admin lets it in; it watches as a spectator.
  const late = await phone(browser, project, 'Марія');
  await join(late, code);
  await expect(late.getByText(/Чекаємо, поки адмін пустить/)).toBeVisible(SLOW);
  await expect(a.getByText('Марія хоче приєднатися')).toBeVisible(SLOW);
  await a.getByRole('alertdialog').getByRole('button', { name: 'Пустити' }).click();
  await expect(late.getByText('Ти глядач — зайдеш у наступній грі')).toBeVisible(SLOW);

  // Тарас nominates Іван (one cannot nominate oneself: the own tile is disabled).
  const victim = names[2]!;
  const b = others[0]!;
  await expect(b.locator('.online-vote__pick', { hasText: names[1]! })).toBeDisabled();
  await b.locator('.online-vote__pick', { hasText: victim }).click();
  await b.locator('.sheet').getByRole('button', { name: 'Висунути' }).click();
  for (const p of phones) await expect(p.locator('.mo-chip', { hasText: victim })).toBeVisible(SLOW);

  // The admin closes the day; everyone votes for Іван in secret.
  await a.getByRole('button', { name: 'До голосування' }).click();
  for (const [i, p] of phones.entries()) {
    await expect(p.getByText('Голосування', { exact: true })).toBeVisible(SLOW);
    await p.locator('.online-vote__pick', { hasText: victim }).click();
    await expect(p.locator('.online-vote__pick.is-on', { hasText: victim })).toBeVisible(SLOW);
    if (i < phones.length - 1) await expect(a.getByText(`Проголосували ${i + 1}/5`)).toBeVisible(SLOW);
  }
  // Everyone voted: the vote closes by itself; Іван leaves (or the game ends if he was the mafioso).
  for (const p of phones) await expect(p.locator('.mg-paper__head')).toBeVisible(SLOW);
  const ended = roles[2] === 'Мафія';
  for (const p of phones) {
    await expect(p.locator('.mg-paper__head')).toHaveText(ended ? 'Перемогли мирні жителі' : 'Гру залишає', SLOW);
    await expect(p.locator('.mg-dead__name', { hasText: victim }).first()).toBeVisible();
    // Every ballot is public after the close.
    await expect(p.locator('.mo-ballots li')).toHaveCount(5);
  }
  // The open game shows the role of the one who left.
  await expect(a.locator('.mg-dead', { hasText: victim }).locator('.mg-dead__role')).toHaveText(roles[2]!);

  for (const p of [...phones, late]) await p.context().close();
});
