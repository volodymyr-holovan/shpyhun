/**
 * Online «Мафія», stages M3 and M4 (concept docs/concepts/10-mafia-online.md §2.4, §8, §14.2), on five
 * phones over the local fake relay:
 * - storage secrecy: at every phase, no phone's localStorage, sessionStorage or IndexedDB holds the
 *   private part, another player's role or another player's night action; the two key holders keep
 *   only their game key and ciphertext;
 * - the narrator «Лише на пристрої адміна»: lines play only on the admin's phone, from the allow-list,
 *   and a reload never repeats a line;
 * - the lock: the host and the standby go silent, a phone without the key takes over and every
 *   phone waits; one holder comes back and the game goes on.
 */
import { test, expect, type Browser, type Page } from '@playwright/test';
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

async function phone(browser: Browser, project: { use: Record<string, unknown> }, name: string): Promise<Page> {
  const context = await browser.newContext({ ...project.use, bypassCSP: true, serviceWorkers: 'block' });
  await redirectRelays(context, relay.port);
  // Test-only: record what the narrator plays (the file's URL), and finish each line at once.
  await context.addInitScript(() => {
    const w = window as unknown as { __plays: string[] };
    w.__plays = [];
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      w.__plays.push(this.src);
      setTimeout(() => this.dispatchEvent(new Event('ended')), 30);
      return Promise.resolve();
    };
  });
  const page = await context.newPage();
  await page.goto('/');
  await openOnline(page);
  await page.locator('#online-name').fill(name);
  return page;
}

async function openOnline(page: Page): Promise<void> {
  await page.locator('.game-tile--mafia').click();
  await page.getByRole('button', { name: 'Грати з різних пристроїв' }).click();
  await expect(page.locator('#online-code')).toBeVisible();
}

async function join(page: Page, code: string): Promise<void> {
  await page.locator('#online-code').fill(code);
  await page.getByRole('button', { name: 'Приєднатися' }).click();
}

/** Look at the own card once; returns the role name. */
async function look(page: Page): Promise<string> {
  await expect(page.locator('.reveal-pad')).toBeVisible(SLOW);
  await page.locator('.reveal-pad').click();
  const title = page.locator('.role-card:not(.role-card--cover) .role-card__title');
  await expect(title).toBeVisible();
  const text = ((await title.textContent()) ?? '').trim();
  const hide = page.getByRole('button', { name: 'Сховати' });
  await expect(hide).toHaveClass(/is-armed/, SLOW);
  await hide.click();
  return text;
}

/** Narrator lines played on a page (the recording's id), without the unlock's silent clip. */
async function plays(page: Page): Promise<string[]> {
  const urls = await page.evaluate(() => (window as unknown as { __plays: string[] }).__plays.slice());
  return urls.filter((u) => !/silence/.test(u)).map((u) => (u.split('/').pop() ?? '').replace(/-[A-Za-z0-9_-]{8}\.m4a.*$/, '').replace(/\.m4a.*$/, ''));
}

interface Stored {
  local: Record<string, string>;
  session: Record<string, string>;
  idb: string[];
}

async function stored(page: Page): Promise<Stored> {
  return page.evaluate(async () => {
    const dump = (s: Storage) => Object.fromEntries(Array.from({ length: s.length }, (_, i) => s.key(i)!).map((k) => [k, s.getItem(k) ?? '']));
    const dbs = typeof indexedDB.databases === 'function' ? (await indexedDB.databases()).map((d) => d.name ?? '') : [];
    return { local: dump(localStorage), session: dump(sessionStorage), idb: dbs };
  });
}

/**
 * Nothing secret in any storage: no private part, no slice, no engine players, no forms, no
 * ballots of others; the public roles only for seats out of the game. Returns whether this phone
 * holds a game key (a holder: key and ciphertext only, still never the plaintext).
 */
function checkStorage(s: Stored, label: string): boolean {
  expect(s.idb, `${label}: IndexedDB`).toEqual([]);
  const all = JSON.stringify({ ...s.local, ...s.session });
  // (A closed vote's ballots are public; open ones live only in the private part.)
  for (const bad of ['"secret"', '"players"', '"forms"', '"nomBy"', '"fam"', '"asks"', '"sugg"', '"notes"', '"res"']) {
    expect(all.includes(bad.replace(/"/g, '\\"')) || all.includes(bad), `${label}: ${bad} in storage`).toBe(false);
  }
  const raw = s.local['shpyhun.v1.net:session'];
  if (!raw) return false;
  const saved = JSON.parse(raw) as { saved: { node: { room: { game: { pub: { roles: (string | null)[]; alive: number[] } | null } } | null; vault?: { keys: unknown[] }; pending: { kind: string; data: unknown }[] } } };
  // The phone's own night choices and ballots are not stored in plain text either: empty markers only.
  for (const i of saved.saved.node.pending) if (['mafia:form', 'mafia:ballot', 'mafia:kamikaze'].includes(i.kind)) expect(i.data, `${label}: a stored ${i.kind}`).toBeNull();
  const pub = saved.saved.node.room?.game.pub;
  if (pub) pub.roles.forEach((r, seat) => expect(r !== null && pub.alive.includes(seat), `${label}: a living seat's role is public`).toBe(false));
  return (saved.saved.node.vault?.keys.length ?? 0) > 0;
}

async function checkAll(pages: Page[], phase: string): Promise<number> {
  let holders = 0;
  for (const [i, p] of pages.entries()) if (checkStorage(await stored(p), `${phase}, phone ${i + 1}`)) holders++;
  return holders;
}

test('online Mafia vault: storage secrecy at every phase, the narrator on the admin phone only, no repeat after a reload', async ({ browser }, info) => {
  test.setTimeout(420_000);
  const project = info.project as unknown as { use: Record<string, unknown> };
  const names = ['Олена', 'Тарас', 'Іван', 'Петро', 'Оксана'];
  const a = await phone(browser, project, names[0]!);
  await a.getByRole('button', { name: 'Створити кімнату' }).click();
  const hero = a.locator('.online-code-hero');
  await expect(hero).toHaveText(/^(?=.*[A-Z])[0-9A-Z]{5}$/, SLOW);
  const code = ((await hero.textContent()) ?? '').trim();
  const says = a.locator('.says');
  const done = () => a.getByRole('dialog').getByRole('button', { name: 'Готово' }).click();
  await says.locator('button', { hasText: 'Ніч триває' }).click();
  await a.getByRole('radio', { name: '45 с' }).click();
  await done();
  // «Ведучий мовчить» → «Лише на пристрої адміна».
  await says.locator('button', { hasText: 'Ведучий мовчить' }).click();
  await a.getByRole('radio', { name: 'Лише на пристрої адміна' }).click();
  await done();
  await expect(says).toContainText('Ведучий говорить лише на пристрої адміна');
  await expect(a.locator('.mo-holders')).toHaveText('Під час гри всі ролі зберігаються лише на двох пристроях: на тому, що веде гру, і на запасному.');
  const others: Page[] = [];
  for (const n of names.slice(1)) {
    const p = await phone(browser, project, n);
    await join(p, code);
    others.push(p);
  }
  const phones = [a, ...others];
  await expect(a.locator('.people__row')).toHaveCount(5, SLOW);
  for (const p of others) await expect(p.locator('.says')).toContainText('Ведучий говорить лише на пристрої адміна', SLOW);
  expect(await checkAll(phones, 'lobby')).toBe(0);

  await a.getByRole('button', { name: /Роздати ролі/ }).click();
  const roles: string[] = [];
  for (const p of phones) roles.push(await look(p));
  // Exactly two phones hold the game key: the host (the admin) and one standby.
  expect(await checkAll(phones, 'deal')).toBe(2);

  // Day 1 → no nominees → the night.
  for (const p of phones) await expect(p.locator('.mo-day')).toBeVisible(SLOW);
  expect(await checkAll(phones, 'day 1')).toBe(2);
  await a.getByRole('button', { name: 'Голосуємо' }).click();
  for (const p of phones) await expect(p.locator('h1.big')).toHaveText('Місто нікого не вигнало', SLOW);
  await a.locator('.dock').getByRole('button', { name: 'Настає ніч' }).click();
  for (const p of phones) await expect(p.locator('.mo-night .reveal-pad')).toBeVisible(SLOW);
  // Every phone picks someone (its own night action stays on its phone, sealed on the wire).
  for (const [i, p] of phones.entries()) {
    await p.locator('.mo-night .reveal-pad').click();
    await expect(p.locator('.mo-form')).toBeVisible();
    await p.waitForTimeout(400);
    const target = names[(i + 1) % 5]!;
    await p.locator('.mo-form .pick', { hasText: new RegExp(`^${target}$`) }).click();
  }
  await a.waitForTimeout(25_000);
  expect(await checkAll(phones, 'night')).toBe(2);
  for (const p of phones) await expect(p.locator('.mo-news')).toBeVisible({ timeout: 60_000 });
  expect(await checkAll(phones, 'morning')).toBe(2);

  // The narrator: only the admin's phone, only allow-listed lines.
  const adminLines = await plays(a);
  expect(adminLines).toContain('night_start');
  expect(adminLines).toContain('discussion_start');
  for (const p of others) expect(await plays(p)).toEqual([]);
  const excluded = /^(vote_start|vote_candidate|vote_allOut|night_closeEyes|night_pass_|cupid_|lovers_|mafia_|don_|commissar|doctor_|courtesan_|maniac_|bodyguard_|journalist_|sergeant_)/;
  for (const id of adminLines) expect(id).not.toMatch(excluded);

  // A reload of the admin's phone in the next step: back in the room, no line of that step again.
  for (const p of phones) await expect(p.locator('.mo-day').or(p.locator('.mg-end'))).toBeVisible({ timeout: 60_000 });
  if (await a.locator('.mo-day').isVisible()) {
    expect(await plays(a)).toContain('vote_nominate');
    await a.reload();
    await openOnline(a);
    await a.getByText(/Повернутися в кімнату/).click();
    await expect(a.locator('.mo-day')).toBeVisible(SLOW);
    await a.waitForTimeout(3_000);
    expect(await plays(a), 'no line repeats after a reload').toEqual([]);
    expect(await checkAll([a], 'after a reload')).toBe(1);
  }
  for (const p of phones) await p.context().close();
});

test('online Mafia vault: the host and the standby go silent — locked, then a holder comes back and the game goes on', async ({ browser }, info) => {
  test.setTimeout(480_000);
  const project = info.project as unknown as { use: Record<string, unknown> };
  const names = ['Ліда', 'Марко', 'Соня', 'Юрко', 'Віра'];
  const a = await phone(browser, project, names[0]!);
  await a.getByRole('button', { name: 'Створити кімнату' }).click();
  const hero = a.locator('.online-code-hero');
  await expect(hero).toHaveText(/^(?=.*[A-Z])[0-9A-Z]{5}$/, SLOW);
  const code = ((await hero.textContent()) ?? '').trim();
  const others: Page[] = [];
  for (const n of names.slice(1)) {
    const p = await phone(browser, project, n);
    await join(p, code);
    others.push(p);
  }
  const phones = [a, ...others];
  await expect(a.locator('.people__row')).toHaveCount(5, SLOW);
  await a.getByRole('button', { name: /Роздати ролі/ }).click();
  for (const p of phones) await look(p);
  for (const p of phones) await expect(p.locator('.mo-day')).toBeVisible(SLOW);

  // Which phones hold the key: the host (the admin's phone) and the standby.
  const holder: boolean[] = [];
  for (const p of phones) holder.push(checkStorage(await stored(p), 'day 1'));
  expect(holder.filter(Boolean)).toHaveLength(2);
  const held = phones.filter((_, i) => holder[i]);
  const rest = phones.filter((_, i) => !holder[i]);
  const ids = await Promise.all(held.map((p) => p.evaluate(() => (window as unknown as { __clientId: string }).__clientId)));
  for (const id of ids) relay.mute(id, true);

  // A phone without the key takes over after the silence; the game waits for a holder.
  const holderNames = held.map((p) => names[phones.indexOf(p)]!);
  for (const p of rest) await expect(p.getByRole('heading', { name: 'Гра чекає' })).toBeVisible({ timeout: 240_000 });
  for (const p of rest) {
    const line = (await p.getByText(/коли повернеться/).textContent()) ?? '';
    for (const n of holderNames) expect(line).toContain(n);
    await expect(p.locator('.pick')).toHaveCount(0);
  }
  // The standby comes back: it takes the game back, the lock screen goes away.
  relay.mute(ids[1]!, false);
  for (const p of rest) await expect(p.getByRole('heading', { name: 'Гра чекає' })).toHaveCount(0, { timeout: 120_000 });
  for (const p of rest) await expect(p.locator('.mo-day')).toBeVisible(SLOW);
  relay.mute(ids[0]!, false);
  for (const p of phones) await p.context().close();
});
