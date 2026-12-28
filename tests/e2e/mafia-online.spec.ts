/**
 * Online «Мафія», stages M0–M2, on five phones (browser contexts) over the local fake relay:
 * create, join, deal, each phone looks at its own card (and only its own), the day, a nomination,
 * the secret vote, the elimination; a late joiner asks and the admin lets it in as a spectator.
 * Stage M2: a full game with a night (equal forms, refusals, the shooter, the dawn, results, the win).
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
const OPEN_CARD = '.role-card:not(.role-card--cover)';
const ROLE_NAMES = ['Мирний житель', 'Мафія', 'Лікар', 'Комісар'];

async function phone(browser: Browser, project: { use: Record<string, unknown> }, name: string): Promise<Page> {
  const context = await browser.newContext({ ...project.use, bypassCSP: true, serviceWorkers: 'block' });
  await redirectRelays(context, relay.port);
  const page = await context.newPage();
  await page.goto('/');
  await page.locator('.game-tile--mafia').click();
  await page.getByRole('button', { name: 'Грати з різних пристроїв' }).click();
  await expect(page.locator('#online-code')).toBeVisible();
  await page.locator('#online-name').fill(name);
  return page;
}

/** A player's name on the list of the day or of the vote. */
const tile = (page: Page, name: string) => page.locator('.mo-day .pick, .mo-vote .pick', { hasText: name });

async function join(page: Page, code: string): Promise<void> {
  await page.locator('#online-code').fill(code);
  await page.getByRole('button', { name: 'Приєднатися' }).click();
}

/** Look at the own card once: open it, read it, «Сховати». Returns the role name. */
async function look(page: Page): Promise<string> {
  await expect(page.locator('.reveal-pad')).toBeEnabled(); // the opening guard
  // Nothing of the card is in the page while it is covered.
  await expect(page.locator('.role-card__title')).toHaveCount(0);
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
  const title = page.locator(`${OPEN_CARD} .role-card__title`);
  await expect(title).toBeVisible();
  const text = ((await title.textContent()) ?? '').trim();
  // Only one card on the page: this phone's own.
  await expect(page.locator(OPEN_CARD)).toHaveCount(1);
  const hide = page.getByRole('button', { name: 'Сховати' });
  await expect(hide).toHaveClass(/is-armed/);
  await hide.click();
  await expect(page.locator(OPEN_CARD)).toHaveCount(0);
  return text;
}

test('online Mafia: lobby, deal, day, nomination, secret vote, elimination, late join', async ({ browser }, info) => {
  test.setTimeout(420_000);
  const project = info.project as unknown as { use: Record<string, unknown> };
  const names = ['Олена', 'Тарас', 'Іван', 'Петро', 'Оксана'];

  const a = await phone(browser, project, names[0]!);
  await a.getByRole('button', { name: 'Створити кімнату' }).click();
  const hero = a.locator('.online-code-hero');
  await expect(hero).toHaveText(/^(?=.*[A-Z])[0-9A-Z]{5}$/, SLOW);
  const code = ((await hero.textContent()) ?? '').trim();
  // The lobby says the lineup for the current member count, and where the roles will be kept.
  await expect(a.locator('.says')).toContainText('У грі лікар, комісар');
  await expect(a.locator('.mo-holders')).toBeVisible();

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
    if (i < phones.length - 1) await expect(a.getByRole('heading', { name: `Подивилися ${i + 1} із 5` })).toBeVisible(SLOW);
  }
  expect(roles.every((r) => ROLE_NAMES.includes(r))).toBe(true);
  expect(roles.filter((r) => r === 'Мафія')).toHaveLength(1);

  // Everyone looked: Day 1 starts by itself. No living player's role is on any screen.
  for (const p of phones) await expect(p.locator('.mo-day')).toBeVisible(SLOW);
  for (const p of phones) for (const r of ROLE_NAMES) await expect(p.getByText(r, { exact: true })).toHaveCount(0);

  // A late joiner asks; the admin lets it in; it watches as a spectator.
  const late = await phone(browser, project, 'Марія');
  await join(late, code);
  await expect(late.getByText(/Чекаємо, поки адмін пустить/)).toBeVisible(SLOW);
  await expect(a.getByText('Марія хоче приєднатися')).toBeVisible(SLOW);
  await a.getByRole('alertdialog').getByRole('button', { name: 'Пустити' }).click();
  await expect(late.getByRole('heading', { name: 'Ти глядач' })).toBeVisible(SLOW);
  await expect(late.locator('.pick, .mo-myrole')).toHaveCount(0);

  // Тарас puts Петро up, thinks better of it, and puts Іван up: one tap each, and a player has one
  // name. (One cannot nominate oneself: the own tile is disabled.) Who did it is on no other phone.
  const victim = names[2]!;
  const b = others[0]!;
  await expect(tile(b, names[1]!)).toBeDisabled();
  await tile(b, names[3]!).click();
  for (const p of phones) await expect(tile(p, names[3]!)).toContainText('висунуто', SLOW);
  await tile(b, victim).click();
  for (const p of phones) {
    await expect(tile(p, victim)).toContainText('висунуто', SLOW);
    await expect(tile(p, names[3]!)).not.toContainText('висунуто', SLOW);
    if (p !== b) await expect(p.locator('.mo-day .pick.is-on')).toHaveCount(0);
  }
  await expect(b.locator('.mo-day .pick.is-on')).toHaveCount(1);

  // The admin closes the day; everyone votes for Іван in secret.
  await a.getByRole('button', { name: 'Голосуємо' }).click();
  for (const [i, p] of phones.entries()) {
    await expect(p.locator('.mo-vote')).toBeVisible(SLOW);
    // Only those who were put up, and «Ніхто».
    await expect(p.locator('.mo-vote .pick')).toHaveText([victim, 'Ніхто']);
    await tile(p, victim).click();
    await expect(p.locator('.mo-vote .pick.is-on', { hasText: victim })).toBeVisible(SLOW);
    if (i < phones.length - 1) await expect(a.getByText(`Проголосували ${i + 1} із 5`)).toBeVisible(SLOW);
  }
  // Everyone voted: the vote closes by itself; Іван leaves (or the game ends if he was the mafioso).
  const ended = roles[2] === 'Мафія';
  // The verdict stays 10 s before the next step: every phone is checked at once (a slow browser
  // checking them one by one could miss the window; the result itself is the same on each).
  await Promise.all(
    phones.map(async (p) => {
      await expect(p.locator('h1.big')).toHaveText(ended ? 'Перемогли мирні жителі' : 'Гру залишає', SLOW);
      const gone = p.locator(ended ? '.mg-people li' : '.mg-gone', { hasText: victim });
      await expect(gone).toBeVisible();
      // Every ballot is public after the close: all five for one player.
      await expect(p.locator('.mo-ballots li')).toHaveCount(1);
      await expect(p.locator('.mo-ballots li')).toContainText(`${victim}5`);
      for (const n of names) await expect(p.locator('.mo-ballots li span')).toContainText(n);
      // The open game shows the role of the one who left.
      await expect(gone).toContainText(roles[2]!);
    }),
  );

  for (const p of [...phones, late]) await p.context().close();
});

/**
 * A normalised DOM skeleton of the night screen: tags, classes, roles, aria attributes, element
 * counts and the text of the live regions; never the other text (names and the question differ by
 * role by design). Equal skeletons = an onlooker cannot tell roles apart by the screen's shape.
 */
async function nightSkeleton(page: Page): Promise<string> {
  return page.evaluate(() => {
    const walk = (e: Element): string => {
      const attrs = ['role', 'aria-live', 'aria-checked', 'disabled', 'type']
        .map((a) => (e.hasAttribute(a) ? `${a}=${a === 'aria-checked' ? 'x' : e.getAttribute(a)}` : ''))
        .filter(Boolean)
        .join(',');
      // Transient states (a pick, the guard arming «Сховати») are not shape.
      const cls = [...e.classList].filter((c) => c !== 'is-on' && c !== 'is-armed').sort().join('.');
      const live = e.getAttribute('aria-live') === 'polite' ? `"${(e.textContent ?? '').trim()}"` : '';
      return `${e.tagName.toLowerCase()}${cls ? '.' + cls : ''}[${attrs}]${live}(${[...e.children].map(walk).join('')})`;
    };
    // Everything but the band: its ⋯ belongs to the room, and the admin's opens another sheet.
    const parts = [...document.querySelectorAll('.mo-night > :not(.band)')];
    return parts.map((e) => `${walk(e)}|${Math.round(e.getBoundingClientRect().height)}`).join('|') || 'none';
  });
}

/** The night looks the same on every phone. Read again on a difference: a second may tick, and be said aloud, between two of them. */
const sameNight = (phones: readonly Page[]) =>
  expect(async () => {
    const seen = await Promise.all(phones.map(nightSkeleton));
    expect(new Set(seen).size, seen.join('\n')).toBe(1);
  }).toPass({ timeout: 4000 });

/** What a phone knows about its owner, on the covered night screen: nothing. */
const SECRET = /Мафія|Лікар|Комісар|Мирний|Ціль|вибір|Кого/;

/** A tap on the covered form (the pad opens on release; the click that follows lands on the grid and must not pick). */
async function openForm(page: Page): Promise<void> {
  await page.locator('.mo-night .reveal-pad').click();
  await expect(page.locator('.mo-form')).toBeVisible();
  await page.waitForTimeout(500);
}

const pickBtn = (page: Page, name: string) => page.locator('.mo-form .pick', { hasText: new RegExp(`^${name}$`) });

test('online Mafia: a full game with a night — equal forms, the shooter, the dawn, results, last word, the win, «Ще раз»', async ({ browser }, info) => {
  // Five WebKit pages under a full parallel run are slow: the night is 45 s of room time regardless.
  test.setTimeout(600_000);
  const project = info.project as unknown as { use: Record<string, unknown> };
  const names = ['Олена', 'Тарас', 'Іван', 'Петро', 'Оксана'];

  const a = await phone(browser, project, names[0]!);
  await a.getByRole('button', { name: 'Створити кімнату' }).click();
  const hero = a.locator('.online-code-hero');
  await expect(hero).toHaveText(/^(?=.*[A-Z])[0-9A-Z]{5}$/, SLOW);
  const code = ((await hero.textContent()) ?? '').trim();
  // 60 s: five scripted WebKit pages need the time to make every pick before the forms lock.
  await a.locator('.says button', { hasText: 'Ніч триває' }).click();
  await a.getByRole('radio', { name: '60 с' }).click();
  await a.getByRole('dialog').getByRole('button', { name: 'Готово' }).click();
  await expect(a.locator('.says')).toContainText('Ніч триває 60 секунд');
  const others: Page[] = [];
  for (const n of names.slice(1)) {
    const p = await phone(browser, project, n);
    await join(p, code);
    others.push(p);
  }
  const phones = [a, ...others];
  await expect(a.locator('.people__row')).toHaveCount(5, SLOW);
  for (const n of names) await expect(a.locator('.people__row', { hasText: n })).toBeVisible(SLOW);

  await a.getByRole('button', { name: /Роздати ролі/ }).click();
  const roles: string[] = [];
  for (const p of phones) {
    await expect(p.locator('.reveal-pad')).toBeVisible(SLOW);
    roles.push(await look(p));
  }
  const who = (role: string) => phones[roles.indexOf(role)]!;
  const nameOf = (role: string) => names[roles.indexOf(role)]!;
  expect(roles.filter((r) => r === 'Мафія')).toHaveLength(1);
  expect(roles).toContain('Лікар');
  expect(roles).toContain('Комісар');

  // Day 1: nobody is nominated; the admin moves on to the night.
  for (const p of phones) await expect(p.locator('.mo-day')).toBeVisible(SLOW);
  await a.getByRole('button', { name: 'Голосуємо' }).click();
  for (const p of phones) await expect(p.locator('h1.big')).toHaveText('Місто нікого не вигнало', SLOW);
  await a.locator('.dock').getByRole('button', { name: 'Настає ніч' }).click();

  // Night 1: every phone shows the same covered form, then the same open form.
  for (const p of phones) await expect(p.locator('.mo-night .reveal-pad')).toBeVisible(SLOW);
  for (const p of phones) await expect(p.getByText('Тримай екран до себе.', { exact: false })).toBeVisible();
  for (const p of phones) await expect(p.locator('.mo-night .reveal-pad')).toBeEnabled();
  await sameNight(phones);
  // The question is not on the screen until the tap.
  for (const p of phones) {
    await expect(p.locator('.mo-form, .mg-ask, .pick')).toHaveCount(0);
    expect(await p.locator('.mo-night').evaluate((e) => e.textContent ?? '')).not.toMatch(SECRET);
  }
  for (const p of phones) await openForm(p);
  // The opening tap picked nobody.
  for (const p of phones) await expect(p.locator('.mo-form .pick.is-on')).toHaveCount(0);
  await sameNight(phones);
  // Every living player on every list, oneself included; nothing greyed out; no progress.
  for (const p of phones) {
    await expect(p.locator('.mo-form .pick')).toHaveCount(5);
    await expect(p.locator('.mo-form .pick:disabled')).toHaveCount(0);
    await expect(p.getByText(/Зробили вибір|\d (із|з) 5|\d\/5/)).toHaveCount(0);
  }

  // A refused tap (oneself) shows the same line in the same place and changes nothing — for every
  // role that refuses itself (the doctor may heal himself once).
  const refusing = phones.filter((_, i) => roles[i] !== 'Лікар');
  await Promise.all(
    refusing.map(async (p) => {
      await pickBtn(p, names[phones.indexOf(p)]!).click();
      await expect(p.locator('.mo-night__refused')).toHaveText('Цього гравця не можна');
      await expect(p.locator('.mo-form .pick.is-on')).toHaveCount(0);
    }),
  );
  await sameNight(refusing);

  // The picks: the mafioso (the shooter) kills a civilian; the doctor heals himself; the commissar checks the mafioso.
  const victimIdx = roles.findIndex((r) => r === 'Мирний житель');
  const victim = names[victimIdx]!;
  const maf = who('Мафія');
  await pickBtn(maf, victim).click();
  await expect(maf.locator('.mg-ask')).toHaveText(`Твій вибір: ${victim}`);
  await expect(maf.locator('.mo-night__shared')).toContainText(`Ціль: ${victim}`);
  await pickBtn(who('Лікар'), nameOf('Лікар')).click();
  await pickBtn(who('Комісар'), nameOf('Мафія')).click();
  for (const [i, p] of phones.entries()) {
    if (['Мафія', 'Лікар', 'Комісар'].includes(roles[i]!)) continue;
    await pickBtn(p, names[(i + 1) % 5]!).click();
  }
  // Every form is now the own pick with «Змінити», of the same shape; the family line is on the mafia's form only.
  for (const p of phones) await expect(p.locator('.mo-form__change')).toHaveText('Змінити');
  await sameNight(phones);
  for (const [i, p] of phones.entries()) if (roles[i] !== 'Мафія') await expect(p.locator('.mo-night__shared')).not.toContainText('Ціль');
  // Put away, the open form is gone at once, with the pick on it.
  await maf.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(maf.locator('.mo-form')).toHaveCount(0);
  expect(await maf.locator('.mo-night').evaluate((e) => e.textContent ?? '')).not.toMatch(SECRET);
  await openForm(maf);
  // «Змінити» reopens the question with the pick kept.
  const civ = phones[victimIdx]!;
  await civ.locator('.mo-form__change').click();
  await expect(civ.locator('.mo-form .pick.is-on')).toHaveCount(1);
  await civ.locator('.mo-form .pick.is-on').click();
  await expect(civ.locator('.mo-form__change')).toBeVisible();

  // The countdown is there for everyone; the forms lock 8 s before the dawn.
  for (const p of phones) await expect(p.locator('.mo-night__shared')).toContainText(/Ще \d+ с|Вибір зафіксовано/);
  for (const p of phones) await expect(p.locator('.mo-form .mg-ask')).toHaveText('Вибір зафіксовано', { timeout: 60_000 });

  // The dawn: the private result first, under a cover (the commissar learns «мафія»), then the news.
  const com = who('Комісар');
  await expect(com.locator('.role-card--cover')).toContainText('Що дала ніч', { timeout: 30_000 });
  await expect(com.locator('.mo-result')).toHaveCount(0);
  await expect(async () => {
    if (await com.locator('.reveal-pad').isVisible()) await com.locator('.reveal-pad').click({ timeout: 3000 });
    await expect(com.locator('.mo-result')).toHaveText(`${nameOf('Мафія')} — мафія`, { timeout: 700 });
  }).toPass({ timeout: 12_000 });
  for (const p of phones) await expect(p.locator('h1.big')).toHaveText('Цієї ночі гине', SLOW);
  for (const p of phones) await expect(p.locator('.mg-gone__name', { hasText: victim })).toBeVisible();

  // The last word: the victim ends it with «Далі».
  await expect(civ.getByText('Твоє останнє слово')).toBeVisible(SLOW);
  await civ.getByRole('button', { name: 'Далі' }).click();

  // Day 2: the town votes the mafioso out.
  const living = phones.filter((_, i) => i !== victimIdx);
  for (const p of living) await expect(p.locator('.mo-day')).toBeVisible(SLOW);
  // Whoever is out watches: no names to tap.
  await expect(civ.locator('.mo-day')).toBeVisible(SLOW);
  await expect(civ.locator('.mo-day .pick')).toHaveCount(0);
  // What the commissar has learned is on the card, and nowhere until it is open.
  await com.getByRole('button', { name: 'Моя роль' }).click();
  await expect(com.locator('.mo-notes')).toHaveCount(0);
  await com.locator('.mg-over .reveal-pad').click();
  await expect(com.locator('.mo-notes')).toContainText(`${nameOf('Мафія')} — мафія`);
  await com.locator('.mg-over').getByRole('button', { name: 'Сховати' }).click();
  await expect(com.locator('.mg-over')).toHaveCount(0);
  const nominator = who('Комісар');
  await tile(nominator, nameOf('Мафія')).click();
  for (const p of living) await expect(tile(p, nameOf('Мафія'))).toContainText('висунуто', SLOW);
  await expect(civ.getByText(`Висунуто: ${nameOf('Мафія')}`)).toBeVisible(SLOW);
  // The admin may be the one who has just tapped a name: the room answers quicker than a hand moves on.
  await a.waitForTimeout(500);
  await a.getByRole('button', { name: 'Голосуємо' }).click();
  for (const p of living) {
    await expect(p.locator('.mo-vote')).toBeVisible(SLOW);
    await tile(p, nameOf('Мафія')).click();
  }
  for (const p of phones) await expect(p.locator('h1.big')).toHaveText('Перемогли мирні жителі', SLOW);
  // The end shows every role.
  await expect(a.locator('.mg-people li')).toHaveCount(5);
  await expect(a.locator('.mg-people li', { hasText: nameOf('Мафія') }).locator('.mg-people__role')).toHaveText('Мафія');

  // «Ще раз»: back to the lobby, the same members.
  await a.getByRole('button', { name: 'Ще гра' }).click();
  for (const p of phones) await expect(p.locator('.online-code-hero')).toBeVisible(SLOW);
  await expect(a.locator('.people__row')).toHaveCount(5);

  for (const p of phones) await p.context().close();
});
