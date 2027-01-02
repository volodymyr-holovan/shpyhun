/** What came with 1.12 (docs/concepts/25-clearer-play.md): rooms from the menu, patch notes, German, the strip, feedback. */
import { test, expect, type Page } from '@playwright/test';
import { notes } from '../../src/core/news/notes/uk';
import { startRelay, type FakeRelay } from './relay';
import { device, entry, hangUp, openTable, SLOW } from './rooms';

const use = (info: { project: unknown }) => (info.project as { use: Record<string, unknown> }).use;
const kept = (page: Page, key: string, value: unknown) => page.addInitScript(([k, v]) => localStorage.getItem(k!) ?? localStorage.setItem(k!, v!), [`shpyhun.v1.${key}`, JSON.stringify(value)]);

test.describe('«Кімната» on the menu', () => {
  let relay: FakeRelay;
  test.beforeAll(async () => {
    relay = await startRelay();
  });
  test.afterEach(hangUp);
  test.afterAll(() => relay.close());

  test('a code leads into its room whatever is played there, and back after a fall', async ({ browser }, info) => {
    test.setTimeout(150_000);
    const { code, phones } = await openTable(browser, use(info), relay, 'telephone', ['Олена', 'Тарас', 'Іван']);
    const phone = await device(browser, use(info), relay);
    const p = await phone.newPage();
    await p.goto('/');
    await p.locator('.menu__room').click();
    const sheet = p.getByRole('dialog', { name: 'Код кімнати' });
    await expect(sheet.getByRole('link', { name: 'правилами кімнат' })).toHaveAttribute('href', './privacy.html#uk');

    // A damaged code is said at once, one without a room after asking for it.
    await sheet.getByRole('textbox').fill('A7');
    await sheet.getByRole('button', { name: 'Приєднатися' }).click();
    await expect(sheet.getByRole('status')).toHaveText('У коді щонайменше 5 літер і цифр.');
    await sheet.getByRole('textbox').fill('A9K0X');
    await sheet.getByRole('button', { name: 'Приєднатися' }).click();
    await expect(sheet.getByRole('button', { name: 'Скасувати' })).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Приєднатися' })).toBeVisible(SLOW);

    await sheet.getByRole('textbox').fill(code.toLowerCase());
    await sheet.getByRole('button', { name: 'Приєднатися' }).click();
    await expect(p.locator('.online-code-hero')).toHaveText(code, SLOW);
    await expect(p.getByText('На хід даємо скільки треба')).toBeVisible(); // the telephone's own clause
    await expect(phones[0]!.locator('.people li')).toHaveCount(4, SLOW);

    // The page is closed; the menu offers the way back, and its × only puts the offer away.
    await p.waitForTimeout(900);
    await p.goto('/');
    await expect(p.locator('.notice--back')).toContainText(code);
    await p.locator('.notice--back .notice__close').click();
    await expect(p.locator('.notice--back')).toHaveCount(0);
    await p.waitForTimeout(400);
    await p.reload();
    await expect(p.locator('.menu__games')).toBeVisible();
    await expect(p.locator('.notice--back')).toHaveCount(0);
    await p.locator('.menu__room').click();
    await p.getByRole('button', { name: new RegExp(`${code}`) }).click();
    await expect(p.locator('.online-code-hero')).toHaveText(code, SLOW);
  });

  test('«Нова гра» offers a phone for each, and the page of rooms the way back to one', async ({ browser }, info) => {
    const c = await device(browser, use(info), relay);
    const p = await c.newPage();
    await p.goto('/');
    await p.locator('.game-tile--codenames').click();
    await p.getByRole('button', { name: 'Нова гра' }).click();
    await p.getByRole('radio', { name: 'У кожного свій' }).click();
    await expect(p.locator('#online-code')).toBeVisible();
    await p.getByRole('radio', { name: 'Один телефон' }).click();
    await expect(p.locator('.screen--codenames-setup')).toBeVisible();
    await entry(c, 'bunker');
  });
});

test('patch notes: a quiet line after an update, shown once, and all of them in the settings', async ({ page }) => {
  await kept(page, 'settings', { v: 1, haptics: false });
  await page.goto('/');
  const strip = page.getByRole('complementary', { name: 'Що нового' });
  await expect(strip).toBeVisible();
  // It covers nothing: the games stand under it.
  const [s, games] = [await strip.boundingBox(), await page.locator('.menu__games').boundingBox()];
  expect(s!.y + s!.height).toBeLessThanOrEqual(games!.y + 1);
  await strip.getByRole('button', { name: /Подивитися/ }).click();
  const newest = notes[0]!;
  const pages = newest.pages ?? [];
  await expect(page.getByRole('heading', { name: pages[0]?.title ?? newest.title })).toBeVisible();
  for (let i = 0; i < pages.length; i++) {
    await page.getByRole('button', { name: 'Далі' }).click();
    await page.waitForTimeout(500);
  }
  await expect(page.getByText(newest.lines[0]!)).toBeVisible();
  await page.getByRole('button', { name: 'Готово' }).click();
  await expect(page.locator('.menu__games')).toBeVisible();
  await expect(strip).toHaveCount(0);
  await page.waitForTimeout(400);
  await page.reload();
  await expect(page.locator('.menu__games')).toBeVisible();
  await expect(strip).toHaveCount(0);

  // All of it stays in the settings.
  await page.getByRole('button', { name: 'Налаштування' }).click();
  await page.getByRole('button', { name: 'Що нового' }).click();
  await expect(page.getByRole('heading', { name: /1\.1\.?0?\b.*Оновлення/ }).or(page.getByText('Про нову версію тепер дізнаєтеся'))).not.toHaveCount(0);
  await expect(page.getByText(notes[1]!.lines[0]!)).toBeVisible();
  await page.getByRole('button', { name: /Подивитися/ }).click();
  await expect(page.getByText(newest.lines[0]!)).toBeVisible();
});

test.describe('a German phone', () => {
  test.use({ locale: 'de-DE' });

  test('a new one opens in German, with the game that is not there yet in grey', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'de');
    await expect(page).toHaveTitle(/^Spion, Mafia/);
    await expect(page.getByRole('complementary')).toHaveCount(0); // nothing is new to whoever is new
    const grey = page.getByRole('group', { name: /Lügenmärchen.*Noch in Arbeit/ });
    await expect(grey).toBeVisible();
    await expect(grey.getByRole('button')).toHaveCount(0);
    await page.locator('.game-tile--spy').click();
    await page.getByRole('button', { name: 'Neues Spiel' }).click();
    await page.getByRole('button', { name: 'Rollen austeilen' }).or(page.getByRole('button', { name: 'Austeilen' })).click();
    await page.locator('.reveal-pad').click();
    await expect(page.locator('.role-card:not(.role-card--cover)')).toBeVisible();
    expect(await page.locator('main').innerText()).not.toMatch(/[а-яіїєґ]/i);
  });

  test('one that has always shown Ukrainian goes on in it', async ({ page }) => {
    await kept(page, 'settings', { v: 1, haptics: false });
    await page.goto('/');
    await expect(page.locator('.game-tile--spy')).toContainText('Шпигун');
    await expect(page.locator('html')).toHaveAttribute('lang', 'uk');
  });
});

for (const phone of ['en-US', 'pl-PL'])
  test.describe(`a phone that speaks ${phone}`, () => {
    test.use({ locale: phone });

    test('opens in English, with words and cards of its own and one game in grey', async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(page).toHaveTitle(/^Spy, Mafia/);
      await expect(page.locator('.notice--speak')).toHaveCount(0);
      const grey = page.locator('.game-tile.is-coming');
      await expect(grey).toHaveCount(1);
      await expect(grey).toContainText('Fib House');
      await page.locator('.game-tile--spy').click();
      await page.getByRole('button', { name: 'New game' }).click();
      await page.getByRole('button', { name: /^Deal/ }).click();
      await page.locator('.reveal-pad').click();
      await expect(page.locator('.role-card:not(.role-card--cover)')).toBeVisible();
      expect(await page.locator('main').innerText()).not.toMatch(/[а-яіїєґ]/i);
    });
  });

for (const [phone, lang, grey] of [['ru-RU', 'ru', 'Не переведено']] as const)
  test.describe(`a phone that speaks ${phone}`, () => {
    test.use({ locale: phone });

    test('opens in its language, and one tap leads to the games', async ({ page }) => {
      await page.goto('/');
      const html = page.locator('html');
      await expect(html).toHaveAttribute('lang', lang);
      await expect(page.locator('.game-tile').filter({ hasText: grey })).toHaveCount(10);
      // What the browser would call it on the home screen.
      const manifest = await page.locator('link[rel="manifest"]').getAttribute('href');
      expect(((await (await page.request.get(new URL(manifest!, page.url()).href)).json()) as { lang: string }).lang).toBe(lang);
      // The settings stay within reach: they wake every game.
      await page.locator('.menu__settings').click();
      await expect(page.getByRole('radio', { checked: true })).toContainText('Русский');
      await page.goBack();
      await page.locator('.notice--speak').getByRole('button', { name: 'Українська' }).click();
      await expect(page.getByRole('button', { name: /^Шпигун/ })).toBeVisible();
      await expect(page.locator('.notice--speak')).toHaveCount(0);
      await page.reload();
      await expect(page.locator('.game-tile--spy')).toContainText('Шпигун');
      await expect(html).toHaveAttribute('lang', 'uk');
      await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', './manifest.webmanifest');
    });
  });

test('the strip: who has had the phone, all of the game at a tap, and an end that counts', async ({ page }) => {
  await page.goto('/');
  await page.locator('.game-tile--justone').click();
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await page.getByRole('button', { name: 'Почати' }).click();
  await expect(page.locator('.band .course .is-now')).toHaveCount(1);
  for (let k = 0; k < 20 && !(await page.getByRole('button', { name: 'Показати слово' }).isVisible()); k++) {
    const pad = page.locator('.reveal-pad');
    if (await pad.isVisible()) {
      await expect(pad).toBeEnabled();
      await pad.click();
    }
    const fields = page.locator('.write__field');
    if (await fields.first().isVisible()) {
      for (const [i, f] of (await fields.all()).entries()) await f.fill(`слово${k}${i}`);
      await expect(page.locator('.pass')).toHaveClass(/is-armed/);
      await page.locator('.pass').click();
    }
    await page.waitForTimeout(250);
  }
  await page.getByRole('button', { name: 'Показати слово' }).click();
  await page.waitForTimeout(700);
  await page.getByRole('button', { name: 'Вгадано', exact: true }).click();
  await page.locator('.band .course').click();
  const sheet = page.getByRole('dialog', { name: 'Перебіг гри' });
  await expect(sheet.getByRole('listitem')).toHaveCount(7);
  await page.waitForTimeout(400);
  await sheet.getByRole('button', { name: 'Завершити й порахувати' }).click();
  await expect(page.getByRole('heading', { name: /Вгадано 1\sіз\s7/ })).toBeVisible();

  // The two forms open beside the app, with the game filled in.
  await page.getByRole('button', { name: 'Відгук' }).click();
  const link = page.getByRole('link', { name: /Повідомити про помилку/ });
  await expect(link).toHaveAttribute('target', '_blank');
  const href = new URL((await link.getAttribute('href'))!);
  expect(href.hostname).toBe('docs.google.com');
  expect([...href.searchParams.values()]).toContain('Just One');
});
