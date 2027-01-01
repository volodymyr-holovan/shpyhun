import { test, expect, type Locator, type Page } from '@playwright/test';
import { breathe } from './helpers';

const OPEN_CARD = '.role-card:not(.role-card--cover)';

interface Setup {
  count?: number;
  roles?: string[];
  host?: 'host' | 'phone';
  timer?: number;
  rules?: Record<string, boolean>;
}

/** A 5-player table, by default with a human host and no voice: «Нова гра» → «Роздати ролі». */
async function start(page: Page, s: Setup = {}): Promise<void> {
  await page.goto('/');
  await page.evaluate((setup) => {
    localStorage.clear();
    localStorage.setItem('shpyhun.v1.mafia:setup', JSON.stringify(setup));
  }, { useNames: false, count: 5, mafia: 0, roles: ['doctor', 'commissar'], host: 'host', voiceHost: false, voicePhone: true, timer: 0, rules: {}, ...s });
  await page.reload();
  await page.locator('.game-tile--mafia').click();
  await page.getByRole('button', { name: 'Нова гра' }).click();
  // The table size may come from another game: this setup's own count is what is dealt.
  await expect(page.locator('.stepper__value').first()).toHaveText(String(s.count ?? 5));
  await page.getByRole('button', { name: 'Роздати ролі' }).click();
  await expect(page.locator('.course__said')).toBeVisible();
}

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const pick = (page: Page, seat: number) => page.locator('.pick', { hasText: new RegExp(`^№\\s${seat}$`) });

/** Everybody looks at their card once. Returns the roles by seat. */
async function dealAll(page: Page, n: number): Promise<string[]> {
  const roles: string[] = [];
  for (let i = 0; i < n; i++) {
    await expect(page.locator('.course__said')).toContainText(`${i + 1} із ${n}`);
    // Nothing of the card is in the page before the tap.
    await expect(page.locator(OPEN_CARD)).toHaveCount(0);
    await expect(page.locator('.role-card__title')).toHaveCount(0);
    await page.locator('.reveal-pad').click();
    const title = page.locator(`${OPEN_CARD} .role-card__title`);
    await expect(title).toBeVisible();
    roles.push(((await title.textContent()) ?? '').trim());
    const pass = page.locator('.pass');
    await expect(pass).toHaveClass(/is-armed/);
    await pass.click();
    await expect(page.locator(OPEN_CARD)).toHaveCount(0);
  }
  return roles;
}

/** Day 1 without anybody leaving, into the night. */
async function quietDay(page: Page): Promise<void> {
  await button(page, 'Голосуємо').click();
  await button(page, 'Ніхто').click();
  await expect(page.getByRole('heading', { name: 'Місто нікого не вигнало' })).toBeVisible();
  await button(page, 'Настає ніч').click();
}

async function menu(page: Page, item: string): Promise<void> {
  await button(page, 'Меню гри').click();
  await page.getByRole('dialog').getByRole('button', { name: item }).click();
}

test('host mode: deal, hand-off, a quiet Day 1, a full night, the morning, the end and how it was', async ({ page }) => {
  test.setTimeout(120_000);
  await start(page);
  const roles = await dealAll(page, 5);
  expect([...roles].sort()).toEqual(['Комісар', 'Лікар', 'Мафія', 'Мирний житель', 'Мирний житель']);
  const seat = (role: string) => roles.indexOf(role) + 1;

  // The phone goes to the host.
  await expect(page.getByRole('heading', { name: 'Віддайте телефон ведучому' })).toBeVisible();
  await button(page, 'Почати').click();

  // Day 1: nobody leaves.
  await expect(page.locator('.course__said')).toContainText('День 1');
  await quietDay(page);

  // The page before was for the whole table: the host first asks for closed eyes, over a cover.
  await expect(page.locator('.mg-cover .lead')).toContainText('Усі заплющують очі');
  await expect(page.locator('.mg-woken')).toHaveCount(0);
  await button(page, 'Показати').click();

  // Night 1, read by the host: mafia, doctor, commissar. A pick and «Далі»; no window to wait out.
  const victim = seat('Мирний житель');
  const steps: [role: string, target: number][] = [
    ['Мафія', victim],
    ['Лікар', seat('Лікар')],
    ['Комісар', seat('Мафія')],
  ];
  for (const [role, target] of steps) {
    await expect(page.locator('.mg-woken b')).toHaveText(role);
    await expect(page.locator('.mg-woken span')).toHaveText(`№ ${seat(role)}`);
    await pick(page, target).click();
    if (role === 'Комісар') await expect(page.locator('.mg-answer')).toHaveText('Мафія');
    await button(page, 'Далі').click();
    if (role === 'Мафія') {
      // The game waits, and whoever goes on with it sees the cover first.
      await page.reload();
      await page.locator('.game-tile--mafia').click();
      await button(page, /Продовжити/).click();
      await expect(page.getByText('Екран ведучого')).toBeVisible();
      await expect(page.locator('.mg-woken')).toHaveCount(0);
      await button(page, 'Показати').click();
    }
  }
  await expect(page.locator('.mg-say')).toContainText('Місто прокидається');
  await button(page, 'Далі').click();

  // The morning: who is gone, with the role; then the last word, then Day 2.
  await expect(page.getByRole('heading', { name: 'Цієї ночі гине' })).toBeVisible();
  await expect(page.locator('.mg-gone__name')).toHaveText(`№ ${victim}`);
  await expect(page.locator('.mg-gone__role')).toHaveText('Мирний житель');
  await button(page, 'Останнє слово').click();
  await expect(page.locator('.timer__digits')).toHaveText(/0:(30|2\d)/);
  await button(page, 'Далі').click();
  await expect(page.locator('.course__said')).toContainText('День 2');

  // The town finds the mafioso: the verdict is read first, and only then the winner.
  await button(page, 'Голосуємо').click();
  await expect(pick(page, victim)).toHaveCount(0);
  await pick(page, seat('Мафія')).click();
  await button(page, `Вибуває № ${seat('Мафія')}`).click();
  await expect(page.getByRole('heading', { name: 'Гру залишає' })).toBeVisible();
  await button(page, 'Хто переміг?').click();
  await expect(page.getByRole('heading', { name: 'Перемогли мирні жителі' })).toBeVisible();
  await expect(page.locator('.mg-people li')).toHaveCount(5);
  await expect(page.locator('.mg-people li.is-out')).toHaveCount(2);

  await button(page, 'Як усе було').click();
  const story = page.locator('.mg-story');
  await expect(story).toContainText(`Мафія стріляє: № ${victim}`);
  await expect(story).toContainText(`Комісар перевіряє: № ${seat('Мафія')}, це мафія`);
  await expect(story).toContainText(`Місто виганяє: № ${seat('Мафія')}`);
});

test('the role table is only at night and behind a question', async ({ page }) => {
  await start(page);
  await dealAll(page, 5);
  await button(page, 'Почати').click();
  // Day screens are public: no table there.
  await expect(button(page, 'Стіл')).toHaveCount(0);
  await quietDay(page);
  await expect(button(page, 'Стіл')).toHaveCount(0); // nor on the cover of the night
  await button(page, 'Показати').click();
  await expect(page.locator('.mg-people')).toHaveCount(0);
  await page.getByRole('button', { name: 'Стіл', exact: true }).click();
  await expect(page.locator('.mg-people')).toHaveCount(0);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Показати' }).click();
  await expect(page.locator('.mg-people li')).toHaveCount(5);
  // Put away: the list is gone at once.
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.locator('.mg-people')).toHaveCount(0);
});

test('a reload in the middle of the deal never reopens a card, and everybody sees who looked twice', async ({ page }) => {
  await start(page);
  await page.locator('.reveal-pad').click();
  await expect(page.locator(OPEN_CARD)).toBeVisible();
  await page.waitForTimeout(300);
  await page.reload();
  await page.locator('.game-tile--mafia').click();
  await button(page, /Продовжити/).click();
  await expect(page.locator('.course__said')).toContainText('1 із 5');
  await expect(page.locator('.role-card__title')).toHaveCount(0);
  await expect(page.getByText('Роль сховано.', { exact: false })).toBeVisible();
  // A second look is counted, and the table reads it when the phone comes back.
  await button(page, 'Глянути ще раз').click();
  await expect(page.locator(OPEN_CARD)).toBeVisible();
  await page.locator('.pass.is-armed').click();
  for (let i = 1; i < 5; i++) {
    await page.locator('.reveal-pad').click();
    await page.locator('.pass.is-armed').click();
  }
  await expect(page.locator('.mg-rechecks')).toHaveText('Роль дивилися ще раз: № 1 ×1');
});

test('the card hides at once when the app loses the screen', async ({ page }) => {
  await start(page);
  await page.locator('.reveal-pad').click();
  await expect(page.locator(OPEN_CARD)).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.locator('.role-card__title')).toHaveCount(0);
});

test('a double tap never reaches the button that comes after it', async ({ page }) => {
  await start(page);
  await dealAll(page, 5);
  const twice = async (b: Locator) => {
    await b.dblclick();
    await page.waitForTimeout(300);
  };
  await twice(button(page, 'Почати'));
  // Still the day, not the vote.
  await expect(button(page, 'Голосуємо')).toBeVisible();
  await twice(button(page, 'Голосуємо'));
  await expect(page.getByRole('heading', { name: 'Кого виганяє місто?' })).toBeVisible();
  await twice(button(page, 'Ніхто'));
  await expect(page.getByRole('heading', { name: 'Місто нікого не вигнало' })).toBeVisible();
  await twice(button(page, 'Настає ніч'));
  await expect(page.locator('.mg-woken')).toHaveCount(0);
  await twice(button(page, 'Показати'));
  await expect(page.locator('.mg-woken b')).toHaveText('Мафія');
  await twice(button(page, 'Далі'));
  await expect(page.locator('.mg-woken b')).toHaveText('Лікар');
});

test('hands: equal votes, two defences, and a second round among them', async ({ page }) => {
  await start(page);
  await dealAll(page, 5);
  await button(page, 'Почати').click();
  await button(page, 'Голосуємо').click();
  await button(page, 'Порахувати руки').click();
  const more = (n: number) => button(page, `Більше: Руки за № ${n}`);
  await more(1).click();
  await more(1).click();
  await more(2).click();
  await more(2).click();
  await button(page, 'Порівну, хай виправдаються').click();
  for (const n of [1, 2]) {
    await expect(page.locator('.mg-name')).toHaveText(`№ ${n}`);
    await button(page, 'Далі').click();
  }
  await expect(page.getByRole('heading', { name: 'Голосуємо ще раз' })).toBeVisible();
  await expect(page.locator('.mg-hands li')).toHaveCount(2);
  for (let i = 0; i < 3; i++) await more(2).click();
  await button(page, 'Вибуває № 2').click();
  await expect(page.locator('.mg-gone__name')).toHaveText('№ 2');
});

test('an alibi is said when somebody raises a hand, not before', async ({ page }) => {
  await start(page, { count: 8, roles: ['courtesan'] });
  const roles = await dealAll(page, 8);
  const [a, b] = roles.flatMap((r, i) => (r === 'Мирний житель' ? [i + 1] : []));
  await button(page, 'Почати').click();
  await quietDay(page);
  await button(page, 'Показати').click();
  for (let k = 0; k < 2; k++) {
    // The mafia shoots one, the courtesan is with another.
    const mafia = (await page.locator('.mg-woken b').textContent()) === 'Мафія';
    await pick(page, mafia ? a! : b!).click();
    await button(page, 'Далі').click();
  }
  await button(page, 'Далі').click();
  await button(page, 'Останнє слово').click();
  await button(page, 'Далі').click();
  await button(page, 'Голосуємо').click();
  await button(page, 'Порахувати руки').click();
  await expect(page.locator('.mg-hands li')).toHaveCount(7);
  await expect(page.locator('.mg-hands')).not.toContainText('алібі');
  await expect(page.locator('.mg-hands .icon-btn')).toHaveCount(14);
  await button(page, `Більше: Руки за № ${b}`).click();
  await expect(page.locator('.mg-hands li', { hasText: 'алібі' })).toContainText(`№ ${b}`);
  await expect(button(page, 'Ніхто не вибуває')).toBeVisible();
});

test('the clock of the day goes on under «Моя роль», and the vote holds it', async ({ page }) => {
  test.setTimeout(120_000); // minutes of the page's clock, tick by tick: slow in WebKit
  await page.clock.install();
  await start(page, { timer: 720 });
  for (let i = 0; i < 5; i++) {
    await page.clock.runFor(1000);
    await page.locator('.reveal-pad').click();
    await page.clock.runFor(1000);
    await page.locator('.pass.is-armed').click();
  }
  await page.clock.runFor(1000);
  await button(page, 'Почати').click();
  const digits = page.locator('.timer__digits');
  await expect(page.locator('.timer')).toHaveClass(/timer--long/);
  await page.clock.runFor(60_000);
  const seconds = async () => {
    const [m, s] = ((await digits.textContent()) ?? '').split(':').map(Number);
    return m! * 60 + s!;
  };
  expect(await seconds()).toBeLessThan(665);

  // «Моя роль»: whose, a cover, a card, and back to the same clock.
  await menu(page, 'Моя роль');
  await expect(page.locator('.role-card__title')).toHaveCount(0);
  await page.locator('.mg-over .pick', { hasText: '№ 3' }).click();
  await page.clock.runFor(1000);
  await page.locator('.mg-over .reveal-pad').click();
  await expect(page.locator(OPEN_CARD)).toBeVisible();
  await page.clock.runFor(1000);
  await page.locator('.mg-over .pass.is-armed').click();
  await expect(page.locator('.mg-over')).toHaveCount(0);
  await expect(page.locator('.mg-rechecks')).toContainText('№ 3 ×1');
  const before = await seconds();
  expect(before).toBeLessThan(664);

  await page.clock.runFor(500); // a closed card keeps the buttons under it asleep for 450 ms
  await button(page, 'Голосуємо').click();
  await page.clock.runFor(40_000);
  await button(page, 'Ще поговоримо').click();
  const after = await seconds();
  expect(before - after).toBeLessThan(10);
  await page.clock.runFor(70_000); // under ten minutes the digits have the room again
  await expect(page.locator('.timer')).not.toHaveClass(/timer--long/);
});

test('somebody goes home: asked first, the role is read, the game goes on', async ({ page }) => {
  await start(page, { count: 7 });
  const roles = await dealAll(page, 7);
  await button(page, 'Почати').click();
  const s = roles.indexOf('Мирний житель') + 1;
  await menu(page, 'Хтось пішов');
  await page.locator('.sheet .pick', { hasText: new RegExp(`^№\\s${s}$`) }).click();
  const ask = page.getByRole('alertdialog', { name: `№ ${s} більше не грає?` });
  await ask.getByRole('button', { name: 'Ні' }).click();
  await expect(page.locator('.sheet .pick')).toHaveCount(7);
  await page.locator('.sheet .pick', { hasText: new RegExp(`^№\\s${s}$`) }).click();
  await ask.getByRole('button', { name: /^Так/ }).click();
  const gone = page.getByRole('alertdialog', { name: `Гру залишає № ${s}` });
  await expect(gone).toContainText('Мирний житель');
  await breathe(page); // «Далі» lies where «Так» was: a double tap must not skip the role
  await gone.getByRole('button', { name: 'Далі' }).click();
  await page.waitForTimeout(500); // a closed dialog keeps the buttons under it asleep for 450 ms
  await button(page, 'Голосуємо').click();
  await expect(page.locator('.mg-vote .pick')).toHaveCount(6);
});

test.describe('the phone leads', () => {
  /** The narrated night with a clock the test turns. */
  async function toNight(page: Page, roles: string[] = ['doctor', 'commissar'], rules: Record<string, boolean> = { firstNightKill: true }): Promise<string[]> {
    await page.clock.install();
    await start(page, { host: 'phone', roles, rules });
    const dealt: string[] = [];
    for (let i = 0; i < 5; i++) {
      await page.clock.runFor(1000);
      await page.locator('.reveal-pad').click();
      dealt.push(((await page.locator(`${OPEN_CARD} .role-card__title`).textContent()) ?? '').trim());
      await page.clock.runFor(1000);
      await page.locator('.pass.is-armed').click();
    }
    await expect(page.getByText('Покладіть телефон посередині столу.', { exact: false })).toBeVisible();
    await page.clock.runFor(1000);
    await button(page, 'Почати ніч').click();
    return dealt;
  }
  const window = async (page: Page, ask: string) => {
    for (let k = 0; k < 90 && !(await page.locator('.mg-ask').count()); k++) await page.clock.runFor(1000);
    await expect(page.locator('.mg-ask')).toHaveText(ask);
  };

  test('the night is dark outside a window, a pick leaves no trace, and it reaches the morning by itself', async ({ page }) => {
    test.setTimeout(120_000);
    const roles = await toNight(page);
    await expect(page.locator('.mg-dark')).toBeVisible();
    await expect(page.locator('.pick')).toHaveCount(0);
    await window(page, 'Кого вбиваєте?');
    const victim = roles.indexOf('Мирний житель') + 1;
    await pick(page, victim).click();
    await button(page, 'Підтвердити').click();
    // Dark again: whoever wakes next cannot see whom they chose, not even after «Змінити».
    await expect(page.locator('.pick')).toHaveCount(0);
    await expect(page.locator('.mg-dark')).not.toContainText('№');
    await page.clock.runFor(1000);
    await button(page, 'Змінити').click();
    await expect(page.locator('.pick[aria-checked="true"]')).toHaveCount(0);

    for (let k = 0; k < 200 && !(await page.locator('.mg-gone__name, .mg-end').count()); k++) await page.clock.runFor(1000);
    await expect(page.getByRole('heading', { name: 'Цієї ночі гине' })).toBeVisible();
    await expect(page.locator('.mg-gone__name')).toHaveText(`№ ${victim}`);
  });

  test('put away, the night waits, and the step it stopped at starts over with its answer kept', async ({ page }) => {
    test.setTimeout(120_000);
    await toNight(page);
    await window(page, 'Кого вбиваєте?');
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await expect(page.getByRole('heading', { name: 'Ніч на паузі' })).toBeVisible();
    await expect(page.locator('.mg-ask')).toHaveCount(0);
    // Nothing runs meanwhile.
    await page.clock.runFor(300_000);
    await expect(page.getByRole('heading', { name: 'Ніч на паузі' })).toBeVisible();
    await button(page, 'Усі сплять').click();
    await window(page, 'Кого вбиваєте?');
  });

  test('a player who is out may lead the rest of the game, after a cover of their own', async ({ page }) => {
    test.setTimeout(120_000);
    const roles = await toNight(page);
    await window(page, 'Кого вбиваєте?');
    const victim = roles.indexOf('Мирний житель') + 1;
    await pick(page, victim).click();
    await button(page, 'Підтвердити').click();
    for (let k = 0; k < 200 && !(await page.locator('.mg-gone__name').count()); k++) await page.clock.runFor(1000);
    await page.clock.runFor(1000);
    await menu(page, 'Вибулий веде далі');
    await expect(page.locator('.mg-over')).toContainText(`№ ${victim}`);
    await expect(page.locator('.mg-people')).toHaveCount(0);
    await page.clock.runFor(1000);
    await button(page, 'Відкрити ролі').click();
    await expect(page.locator('.mg-people li')).toHaveCount(5);
    await page.clock.runFor(16_000);
    await expect(page.locator('.mg-people')).toHaveCount(0);
  });
});
