/**
 * Online «Мафія», stages M0–M2, on five phones (browser contexts) over the local fake relay:
 * create, join, deal, each phone looks at its own card (and only its own), the day, a nomination,
 * the secret vote, the elimination; a late joiner asks and the admin lets it in as a spectator.
 * Stage M2: a full game with a night (equal forms, refusals, the shooter, the dawn, results, the win).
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
  test.setTimeout(420_000);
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
  const ended = roles[2] === 'Мафія';
  // The verdict stays 10 s before the next step: every phone is checked at once (a slow browser
  // checking them one by one could miss the window; the result itself is the same on each).
  await Promise.all(
    phones.map(async (p) => {
      await expect(p.locator('.mg-paper__head')).toHaveText(ended ? 'Перемогли мирні жителі' : 'Гру залишає', SLOW);
      await expect(p.locator('.mg-dead__name', { hasText: victim }).first()).toBeVisible();
      // Every ballot is public after the close.
      await expect(p.locator('.mo-ballots li')).toHaveCount(5);
      // The open game shows the role of the one who left.
      await expect(p.locator('.mg-dead', { hasText: victim }).locator('.mg-dead__role').first()).toHaveText(roles[2]!);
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
    const body = document.querySelector('.mo-night .online__body');
    const dock = document.querySelector('.mo-night .dock');
    const r = body?.getBoundingClientRect();
    return `${body ? walk(body) : 'none'}|${dock ? walk(dock) : 'none'}|${r ? Math.round(r.height) : 0}`;
  });
}

/** A tap on the covered form (the pad opens on release; the click that follows lands on the grid and must not pick). */
async function openForm(page: Page): Promise<void> {
  await page.locator('.mo-night .reveal-pad').click();
  await expect(page.locator('.mo-form')).toBeVisible();
  await page.waitForTimeout(500);
}

const pickBtn = (page: Page, name: string) => page.locator('.mo-pick', { hasText: new RegExp(`^${name}$`) });

test('online Mafia: a full game with a night — equal forms, the shooter, the dawn, results, last word, the win, «Ще раз»', async ({ browser }, info) => {
  // Five WebKit pages under a full parallel run are slow: the night is 45 s of room time regardless.
  test.setTimeout(600_000);
  const project = info.project as unknown as { use: Record<string, unknown> };
  const names = ['Олена', 'Тарас', 'Іван', 'Петро', 'Оксана'];

  const a = await phone(browser, project, names[0]!);
  await a.getByRole('button', { name: 'Створити кімнату' }).click();
  const hero = a.locator('.online-code-hero');
  await expect(hero).toHaveText(/^\d{4}-\d{4}-\d{4}$/, SLOW);
  const code = ((await hero.textContent()) ?? '').trim();
  // 60 s: five scripted WebKit pages need the time to make every pick before the forms lock.
  await a.getByRole('radio', { name: '60 с' }).click();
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
  for (const p of phones) await expect(p.getByText('Кандидати')).toBeVisible(SLOW);
  await a.getByRole('button', { name: 'До голосування' }).click();
  for (const p of phones) await expect(p.locator('.mg-paper__head')).toHaveText('Сьогодні ніхто не залишає гру', SLOW);
  await a.locator('.dock').getByRole('button', { name: 'Ніч' }).click();

  // Night 1: every phone shows the same covered form, then the same open form.
  for (const p of phones) await expect(p.locator('.mo-night .reveal-pad')).toBeVisible(SLOW);
  for (const p of phones) await expect(p.getByText('Тримайте екран до себе', { exact: false })).toBeVisible();
  const covered = await Promise.all(phones.map(nightSkeleton));
  expect(new Set(covered).size).toBe(1);
  // The question is not on the screen until the tap.
  for (const p of phones) await expect(p.locator('.mo-form__q')).toHaveCount(0);
  for (const p of phones) await openForm(p);
  // The opening tap picked nobody.
  for (const p of phones) await expect(p.locator('.mo-pick.is-on')).toHaveCount(0);
  const open = await Promise.all(phones.map(nightSkeleton));
  expect(new Set(open).size, open.join('\n')).toBe(1);
  // Every living player on every list, oneself included; nothing greyed out; no progress.
  for (const p of phones) {
    await expect(p.locator('.mo-pick')).toHaveCount(5);
    await expect(p.locator('.mo-pick:disabled')).toHaveCount(0);
    await expect(p.getByText(/Зробили вибір|\d\/5/)).toHaveCount(0);
  }

  // A refused tap (oneself) shows the same line in the same place and changes nothing — for every
  // role that refuses itself (the doctor may heal himself once).
  const refusing = phones.filter((_, i) => roles[i] !== 'Лікар');
  await Promise.all(
    refusing.map(async (p) => {
      await pickBtn(p, names[phones.indexOf(p)]!).click();
      await expect(p.locator('.mo-form__refuse')).toHaveText('Цього гравця обрати не можна');
      await expect(p.locator('.mo-pick.is-on')).toHaveCount(0);
    }),
  );
  const refused = await Promise.all(refusing.map(nightSkeleton));
  expect(new Set(refused).size, refused.join('\n')).toBe(1);

  // The picks: the mafioso (the shooter) kills a civilian; the doctor heals himself; the commissar checks the mafioso.
  const victimIdx = roles.findIndex((r) => r === 'Мирний житель');
  const victim = names[victimIdx]!;
  const maf = who('Мафія');
  await pickBtn(maf, victim).click();
  await expect(maf.locator('.mo-form__change')).toContainText(`Твій вибір: ${victim}`);
  await expect(maf.locator('.mo-form__shared')).toContainText(`Ціль: ${victim}`);
  await pickBtn(who('Лікар'), nameOf('Лікар')).click();
  await pickBtn(who('Комісар'), nameOf('Мафія')).click();
  for (const [i, p] of phones.entries()) {
    if (['Мафія', 'Лікар', 'Комісар'].includes(roles[i]!)) continue;
    await pickBtn(p, names[(i + 1) % 5]!).click();
  }
  // Every form collapsed to the own pick, with «змінити»; the family line is on the mafia's form only.
  for (const p of phones) await expect(p.locator('.mo-form__change')).toContainText('змінити');
  for (const [i, p] of phones.entries()) if (roles[i] !== 'Мафія') await expect(p.locator('.mo-form__shared')).not.toContainText('Ціль');
  // «змінити» reopens the question with the pick kept.
  const civ = phones[victimIdx]!;
  await civ.locator('.mo-form__change').click();
  await expect(civ.locator('.mo-pick.is-on')).toHaveCount(1);
  await civ.locator('.mo-pick.is-on').click();
  await expect(civ.locator('.mo-form__change')).toBeVisible();

  // The countdown is there for everyone; the forms lock 8 s before the dawn.
  for (const p of phones) await expect(p.locator('.mo-form__shared')).toContainText(/Ще \d+ с|Вибір зафіксовано/);
  for (const p of phones) await expect(p.locator('.mo-form__q')).toHaveText('Вибір зафіксовано', { timeout: 60_000 });

  // The dawn: the private result first (the commissar learns «мафія»), then the paper.
  await expect(who('Комісар').locator('.mo-result__line')).toHaveText(`${nameOf('Мафія')} — мафія`, { timeout: 30_000 });
  for (const [i, p] of phones.entries()) if (i !== victimIdx && roles[i] !== 'Комісар') await expect(p.locator('.mo-result__line, .mg-paper__head').first()).toBeVisible(SLOW);
  for (const p of phones) await expect(p.locator('.mg-paper__head')).toHaveText('Цієї ночі місто втратило', SLOW);
  for (const p of phones) await expect(p.locator('.mg-dead__name', { hasText: victim })).toBeVisible();

  // The last word: the victim ends it with «Далі».
  await expect(civ.getByText('Твоє останнє слово')).toBeVisible(SLOW);
  await civ.getByRole('button', { name: 'Далі' }).click();

  // Day 2: the town votes the mafioso out.
  const living = phones.filter((_, i) => i !== victimIdx);
  for (const p of living) await expect(p.getByText('Кандидати')).toBeVisible(SLOW);
  await expect(civ.getByText('Кандидати')).toBeVisible(SLOW);
  const nominator = who('Комісар');
  await nominator.locator('.online-vote__pick', { hasText: nameOf('Мафія') }).click();
  await nominator.locator('.sheet').getByRole('button', { name: 'Висунути' }).click();
  for (const p of phones) await expect(p.locator('.mo-chip', { hasText: nameOf('Мафія') })).toBeVisible(SLOW);
  await a.getByRole('button', { name: 'До голосування' }).click();
  for (const p of living) {
    await expect(p.getByText('Голосування', { exact: true })).toBeVisible(SLOW);
    await p.locator('.online-vote__pick', { hasText: nameOf('Мафія') }).click();
  }
  for (const p of phones) await expect(p.locator('.mg-paper__head')).toHaveText('Перемогли мирні жителі', SLOW);
  // The end shows every role.
  await expect(a.locator('.mg-dead', { hasText: nameOf('Мафія') }).locator('.mg-dead__role')).toHaveText('Мафія');

  // «Ще раз»: back to the lobby, the same members.
  await a.getByRole('button', { name: 'Ще раз' }).click();
  for (const p of phones) await expect(p.locator('.online-code-hero')).toBeVisible(SLOW);
  await expect(a.locator('.people__row')).toHaveCount(5);

  for (const p of phones) await p.context().close();
});
