import { test, expect } from '@playwright/test';
import { breathe, clearStorage, dealAll, openAnswers, openSpy, passOn, setPlayers, swipeOver, tapAndRead } from './helpers';

test.beforeEach(async ({ page }) => {
  await clearStorage(page);
});

test('full round: one spy, everyone else sees the same location, reveal matches', async ({ page }) => {
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await setPlayers(page, 5);
  await page.getByRole('button', { name: 'Роздати ролі' }).click();
  const cards = await dealAll(page, 5);

  const spies = cards.filter((c) => c.title === 'Шпигун');
  const civ = cards.filter((c) => c.title !== 'Шпигун');
  expect(spies).toHaveLength(1);
  expect(new Set(civ.map((c) => c.title)).size).toBe(1);
  // Same template: every card has a line about the set and the same footprint (the role word is
  // «Шпигун» for every spy, set at the deal's one size).
  for (const c of cards) expect(c.note).toMatch(/^Набір /);
  expect(new Set(cards.map((c) => `${c.box.width}x${c.box.height}`)).size).toBe(1);

  // The last «Сховати» leads straight into the round.
  await expect(page.locator('.round__starter')).toBeVisible();
  const end = await openAnswers(page);
  expect(end.location).toBe(civ[0]!.title);
  expect(end.spies).toBe(`Гравець ${cards.findIndex((c) => c.title === 'Шпигун') + 1}`);
  await page.getByRole('button', { name: 'Ще раунд' }).click();
  await expect(page.locator('.course__said')).toContainText('1 із 5');
});

test('the vote: nothing is on the page before it is opened, and talking on is possible until then', async ({ page }) => {
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await setPlayers(page, 3);
  await page.getByRole('button', { name: 'Роздати ролі' }).click();
  const cards = await dealAll(page, 3);
  const answer = cards.find((c) => c.title !== 'Шпигун')!.title;
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Голосуємо' }).click();
  await expect(page.locator('.answer--closed')).toHaveCount(2);
  expect(await page.locator('.screen').innerHTML()).not.toContain(answer);
  // A tap at once does nothing: the answers sit where the round's buttons were.
  await page.evaluate(() => document.querySelectorAll<HTMLButtonElement>('.answer--closed').forEach((b) => b.click()));
  await expect(page.locator('.answer--closed')).toHaveCount(2);
  await page.getByRole('button', { name: 'Ще поговоримо' }).click();
  await expect(page.locator('.round__starter')).toBeVisible();
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Голосуємо' }).click();
  await page.waitForTimeout(700);
  await page.getByRole('button', { name: 'Відкрити, хто шпигун' }).click();
  // The spy may still guess: the location stays closed and there is no way back to the talk.
  await expect(page.getByRole('heading', { name: 'Шпигуне, яка це локація?' })).toBeVisible();
  expect(await page.locator('.screen').innerHTML()).not.toContain(answer);
  await expect(page.getByRole('button', { name: 'Ще поговоримо' })).toHaveCount(0);
});

test('the end: opening the answers moves nothing, and a second tap starts no new round', async ({ page }) => {
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await setPlayers(page, 4);
  await page.getByRole('button', { name: 'Роздати ролі' }).click();
  await dealAll(page, 4);
  await page.getByRole('button', { name: 'Голосуємо' }).click();
  await expect(page.locator('.answer--closed.is-armed')).toHaveCount(2);
  const places = () => page.locator('.answer').evaluateAll((all) => all.map((e) => ((e as HTMLElement).offsetTop << 12) + (e as HTMLElement).offsetHeight));
  const closed = await places();
  await page.getByRole('button', { name: 'Відкрити, хто шпигун' }).click();
  await expect(page.locator('.answer--closed')).toHaveCount(1);
  expect(await places()).toEqual(closed);
  // The last answer and a tap on whatever stands in the dock right after, in one step in the page.
  await page.evaluate(async () => {
    document.querySelector<HTMLButtonElement>('.answer--closed')!.click();
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
    document.querySelectorAll<HTMLButtonElement>('.dock button').forEach((b) => b.click());
  });
  await expect(page.locator('.answer--closed')).toHaveCount(0);
  await expect(page.locator('.sheet')).toHaveCount(0);
  expect(await places()).toEqual(closed);
  await page.getByRole('button', { name: 'Ще раунд' }).click();
  await expect(page.locator('.course__said')).toContainText('1 із 4');
});

test('the clock waits for a tap, pauses, and takes a minute more', async ({ page }) => {
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await setPlayers(page, 3);
  await page.getByRole('button', { name: /^Раунд/ }).click();
  await page.locator('.sheet').getByRole('radio').nth(1).click(); // the length we suggest
  await page.locator('.sheet').getByRole('button', { name: 'Готово' }).click();
  await breathe(page);
  await page.getByRole('button', { name: 'Роздати ролі' }).click();
  await dealAll(page, 3);
  const digits = page.locator('.timer__digits');
  const full = ((await digits.textContent()) ?? '').trim();
  await page.waitForTimeout(1500);
  await expect(digits).toHaveText(full);
  await page.getByRole('button', { name: 'Запустити таймер' }).click();
  await expect(digits).not.toHaveText(full, { timeout: 5000 });
  await page.getByRole('button', { name: 'Пауза' }).click();
  const stopped = ((await digits.textContent()) ?? '').trim();
  await page.waitForTimeout(1500);
  await expect(digits).toHaveText(stopped);
  await page.getByRole('button', { name: 'Додати хвилину' }).click();
  await expect(digits).not.toHaveText(stopped);
});

test('a name written on the cover is kept for the round and the next one', async ({ page }) => {
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await setPlayers(page, 3);
  await page.getByRole('button', { name: 'Роздати ролі' }).click();
  await page.getByRole('button', { name: 'Вписати ім’я' }).click();
  await page.locator('.sheet input').fill('Оля');
  await page.locator('.sheet').getByRole('button', { name: 'Записати' }).click();
  await expect(page.locator('.cover__name')).toHaveText('Оля');
  // The tap that closed the sheet opened nothing under it.
  await expect(page.locator('.role-card:not(.role-card--cover)')).toHaveCount(0);
  await tapAndRead(page);
  await passOn(page);
  await expect(page.locator('.cover__name')).toHaveText('Гравець\u00a02');
});

test('the role stays until passed; the opening tap cannot pass; a swipe opens nothing', async ({ page }) => {
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await setPlayers(page, 3);
  await page.getByRole('button', { name: 'Роздати ролі' }).click();
  // The cover has no pass button; a swipe across the pad reveals nothing.
  await expect(page.locator('.pass')).toHaveCount(0);
  await page.waitForTimeout(500);
  await swipeOver(page);
  await expect(page.locator('.role-card:not(.role-card--cover)')).toHaveCount(0);
  // Open the card and tap «Передати» right away, in one step in the page, so a slow runner
  // cannot reach the button only after it armed: the tap must do nothing.
  await page.waitForTimeout(500); // the hand-over guard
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
  await expect(page.locator('.course__said')).toContainText('1 із 3');
  await expect(page.locator('.role-card:not(.role-card--cover)')).toHaveCount(1);
  // Pass, then tap the next pad at once, in one step in the page (a double tap): inside the
  // hand-over guard nothing opens, however slow the runner is.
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
  await expect(page.locator('.course__said')).toContainText('2 із 3');
  await page.waitForTimeout(250);
  await expect(page.locator('.role-card:not(.role-card--cover)')).toHaveCount(0);
});

test('leaving the app hides an open role; the player can still pass, a second look is public', async ({ page }) => {
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await setPlayers(page, 3);
  await page.getByRole('button', { name: 'Роздати ролі' }).click();
  await tapAndRead(page);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.locator('.role-card:not(.role-card--cover)')).toHaveCount(0);
  await expect(page.getByText(/^Роль сховано\. Якщо відкриєте ще раз/)).toBeVisible();
  await passOn(page);
  await expect(page.locator('.course__said')).toContainText('2 із 3');
});

test('reload in the middle of the deal resumes on the hand-over screen, never on an open card', async ({ page }) => {
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await setPlayers(page, 4);
  await page.getByRole('button', { name: 'Роздати ролі' }).click();
  await tapAndRead(page);
  await passOn(page);
  // Player 2 opens the card, then the page reloads with it open.
  await tapAndRead(page);
  await page.reload();
  await expect(page.locator('.game-tile--spy')).toContainText('Незавершена гра');
  await openSpy(page);
  await expect(page.locator('.home__state')).toHaveText('Гру не завершено. Роль подивилися 2 із 4.');
  await page.getByRole('button', { name: 'Продовжити' }).click();
  await expect(page.locator('.course__said')).toContainText('2 із 4');
  await expect(page.locator('.role-card:not(.role-card--cover)')).toHaveCount(0);
  await expect(page.getByText('Роль сховано')).toBeVisible();
});

test('back during the deal asks before leaving', async ({ page }) => {
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await page.getByRole('button', { name: 'Роздати ролі' }).click();
  await page.goBack();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await page.getByRole('button', { name: 'Грати далі' }).click();
  await expect(page.locator('.deal')).toBeVisible();
  await page.goBack();
  await page.getByRole('button', { name: 'Вийти з гри' }).click();
  await expect(page.getByRole('button', { name: 'Нова гра' })).toBeVisible();
});

test('large group: 30 players deal through without errors', async ({ page }) => {
  test.setTimeout(180_000);
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await setPlayers(page, 30);
  await expect(page.locator('.say').first()).toHaveText('Серед нас чотири шпигуни');
  await page.getByRole('button', { name: 'Роздати ролі' }).click();
  const cards = await dealAll(page, 30);
  expect(cards.filter((c) => c.title === 'Шпигун')).toHaveLength(4);
});

test('re-check is public: the round screen shows who looked', async ({ page }) => {
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await setPlayers(page, 3);
  await page.getByRole('button', { name: 'Роздати ролі' }).click();
  await dealAll(page, 3);
  await page.getByRole('button', { name: 'Моя роль' }).click();
  await page.locator('.pick', { hasText: 'Гравець 2' }).click();
  await tapAndRead(page);
  // «Сховати» takes the pad's place, hides the card and closes the sheet.
  await page.locator('.sheet').getByRole('button', { name: 'Сховати' }).click();
  await expect(page.locator('.sheet')).toHaveCount(0);
  await expect(page.locator('.role-card')).toHaveCount(0);
  await expect(page.getByText('Перевіряли роль: Гравець 2', { exact: true })).toBeVisible();
});

test('the public location list contains the answer', async ({ page }) => {
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await setPlayers(page, 3);
  await page.getByRole('button', { name: 'Роздати ролі' }).click();
  const cards = await dealAll(page, 3);
  const answer = cards.find((c) => c.title !== 'Шпигун')!.title;
  // A tall screen has the list on the table already; a shorter one keeps it behind a button.
  const button = page.getByRole('button', { name: 'Локації' });
  if (await button.count()) await button.click();
  await expect(page.locator('.loc-grid li', { hasText: answer }).first()).toBeVisible();
});

test('corrupted storage does not break the app', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem('shpyhun.v1.settings', '{not json');
    localStorage.setItem('shpyhun.v1.setup', JSON.stringify({ count: 'many', moduleIds: [{}], __proto__: { x: 1 } }));
    localStorage.setItem('shpyhun.v1.game', JSON.stringify({ v: 1, players: ['a'], spies: [5] }));
  });
  await page.reload();
  await expect(page.locator('.notice')).toContainText('не вдалося прочитати');
  await openSpy(page);
  await expect(page.getByRole('button', { name: 'Нова гра' })).toBeVisible();
});

/* ─────────────────────────── «Схоже слово» ─────────────────────────── */

test('a similar word: nobody is told who the spy is, there is no list, and the end says both words', async ({ page }) => {
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await setPlayers(page, 5);
  await page.getByRole('button', { name: 'Називаємо асоціації' }).click();
  await page.getByRole('radio', { name: /^Схоже слово/ }).click();
  await expect(page.locator('.sheet').getByRole('switch')).toHaveCount(1);
  await page.locator('.sheet').getByRole('button', { name: 'Готово' }).click();
  await expect(page.getByRole('button', { name: 'У шпигуна схоже слово' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Загадуємо/ })).toHaveCount(0);
  await breathe(page);
  await page.getByRole('button', { name: 'Роздати слова' }).click();

  await expect(page.locator('.reveal-pad').first()).toHaveText('Відкрити слово');
  const cards = await dealAll(page, 5);
  const count = new Map<string, number>();
  for (const c of cards) count.set(c.title, (count.get(c.title) ?? 0) + 1);
  expect([...count.values()].sort()).toEqual([1, 4]);
  // The cards differ in the word alone.
  expect(new Set(cards.map((c) => c.note))).toEqual(new Set(['У когось слово трохи інше']));
  expect(new Set(cards.map((c) => `${c.box.width}x${c.box.height}`)).size).toBe(1);
  const odd = cards.findIndex((c) => count.get(c.title) === 1);
  const both = [...count.keys()];

  await expect(page.getByText('Одне слово про своє, і далі по колу.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Локації' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Моє слово' })).toBeVisible();
  for (const w of both) expect(await page.locator('.screen').innerHTML()).not.toContain(w);

  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Голосуємо' }).click();
  await page.waitForTimeout(700);
  for (const w of both) expect(await page.locator('.screen').innerHTML()).not.toContain(w);
  await page.getByRole('button', { name: 'Відкрити, хто шпигун' }).click();
  await expect(page.getByRole('heading', { name: 'Шпигуне, яке слово в решти?' })).toBeVisible();
  await expect(page.locator('.answer').first()).toContainText(`зі словом «${cards[odd]!.title}»`);
  await expect(page.locator('.answer').first()).toContainText(new RegExp(`Гравець\\s${odd + 1}`));
  const table = cards[odd === 0 ? 1 : 0]!.title;
  expect(await page.locator('.screen').innerHTML()).not.toContain(table);
  await page.getByRole('button', { name: 'Відкрити слово решти' }).click();
  await expect(page.locator('.answer').last()).toContainText(table);
  // The choice stays for the next round and the next start.
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: 'Ще раунд' }).click();
  await expect(page.locator('.reveal-pad').first()).toHaveText('Відкрити слово');
});

test.describe('a phone with «Reduce motion» on', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  // The names flickered between two sizes on every frame: a size set by a script took effect a frame late.
  test('the name on the cover is fitted once and holds still', async ({ page }) => {
    await page.getByRole('button', { name: 'Нова гра' }).click();
    await setPlayers(page, 5);
    await page.getByRole('button', { name: 'Роздати ролі' }).click();
    const name = page.locator('.cover__name .fit');
    await expect(name).toBeVisible();
    const seen = await name.evaluate(async (el) => {
      const sizes: string[] = [];
      for (let i = 0; i < 30; i++) {
        await new Promise(requestAnimationFrame);
        sizes.push(getComputedStyle(el).fontSize);
      }
      return { sizes: [...new Set(sizes.slice(3))], cut: el.scrollWidth > el.parentElement!.clientWidth + 1 };
    });
    expect(seen.sizes).toHaveLength(1);
    expect(seen.cut).toBe(false);
  });
});
