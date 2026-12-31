import { expect, test, type Page } from '@playwright/test';

/** The page of games behind the search field of the menu (docs/concepts/17-many-games.md). */
const names = (page: Page) => page.locator('.fields .game-tile__name');
const open = async (page: Page) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Знайти гру' }).click();
  await expect(page.locator('.screen--games')).toBeVisible();
};
const field = (page: Page) => page.getByRole('searchbox', { name: 'Знайти гру' });

test('a game is found by a description with mistakes and opens; «back» finds the page as it was', async ({ page }) => {
  await open(page);
  await expect(page.locator('.games-shelf__name')).toHaveText(['Ролі й блеф', 'Суперечки', 'Слова', 'Малюнки', 'Знання']);
  // The field that was tapped on the menu has the cursor here.
  await expect(field(page)).toBeFocused();
  await page.keyboard.type('один малюе, другий вгадуе по колу');
  await expect(names(page)).toHaveText(['Зіпсований телефон']);
  await page.locator('.fields .game-tile__open').click();
  await expect(page.locator('.screen--telephone-home')).toBeVisible();
  await page.goBack();
  await expect(field(page)).toHaveValue('один малюе, другий вгадуе по колу');
  await expect(names(page)).toHaveText(['Зіпсований телефон']);
  await page.getByRole('button', { name: 'Очистити пошук' }).click();
  await expect(page.locator('.games-shelf')).toHaveCount(5);
  await page.getByRole('button', { name: 'Назад' }).click();
  await expect(page.locator('.menu__games')).toBeVisible();
});

test('the text about people fills the chip, and nothing found says so', async ({ page }) => {
  await open(page);
  await field(page).fill('нас двадцятеро');
  await expect(page.locator('.games-chips .chip').first()).toHaveText('Нас 20');
  await expect(names(page)).toHaveText(['Шпигун', 'Мафія', 'Alias']);
  await field(page).fill('футбол');
  await expect(page.locator('.games-none')).toContainText('Такої гри ще немає');
  await expect(names(page)).toHaveCount(0);
});

test('chips: how many we are, what kind, and favourites that stay after a restart', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Скільки нас?' }).click();
  await page.getByRole('button', { name: 'Менше: гравці' }).click();
  await page.getByRole('button', { name: 'Менше: гравці' }).click();
  await page.getByRole('button', { name: 'Показати ігри' }).click();
  await expect(names(page)).toHaveText(['Шпигун', 'Зайвий художник', 'Зіпсований телефон', 'Just One', '17%', 'Брехалище']);

  await page.getByRole('button', { name: 'Які ігри' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('button', { name: 'Малюнки' }).click();
  await sheet.getByRole('button', { name: 'з дітьми' }).click();
  await sheet.getByRole('button', { name: 'Показати 1 гру' }).click();
  await expect(names(page)).toHaveText(['Зіпсований телефон']);
  await expect(page.locator('.games-chips .chip').last()).toHaveText('Малюнки, з дітьми');

  const star = page.getByRole('button', { name: 'Зіпсований телефон: улюблена' });
  await expect(star).toHaveAttribute('aria-pressed', 'false');
  await star.click();
  await expect(star).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(500); // stored a moment later
  await open(page);
  await expect(page.locator('.games-shelf').first()).toContainText('Ваші');
  await expect(page.locator('.games-shelf').first().locator('.game-tile__name')).toHaveText(['Зіпсований телефон']);
  await page.getByRole('button', { name: 'Улюблені', exact: true }).click();
  await expect(names(page)).toHaveText(['Зіпсований телефон']);
  // The number said here is the number of players in every game.
  await page.locator('.fields .game-tile__open').click();
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await expect(page.locator('.stepper__value').first()).toHaveText('3');
});

test('the search that comes late does not open over a game chosen meanwhile', async ({ page }) => {
  let arrive = () => {};
  const late = new Promise<void>((r) => (arrive = r));
  await page.route(/\/Games[-.][^/]*$/, async (r) => {
    await late;
    await r.continue();
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Знайти гру' }).click();
  await page.getByRole('button', { name: /^Codenames\./ }).click();
  await expect(page.getByRole('button', { name: 'Нова гра' })).toBeVisible();
  arrive();
  await page.waitForTimeout(700);
  await expect(page.getByRole('heading', { name: 'Codenames' })).toBeVisible();
  await expect(page.getByRole('searchbox')).toHaveCount(0);
});
