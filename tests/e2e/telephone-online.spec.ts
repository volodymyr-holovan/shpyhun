/** «Зіпсований телефон» in a room (docs/concepts/16-broken-telephone.md §6): everybody works at once, a chain each. */
import { expect, test, type Page } from '@playwright/test';
import { startRelay, type FakeRelay } from './relay';
import { openTable, SLOW, hangUp } from './rooms';
import { breathe } from './helpers';
import { openWork, scrawl, strokes } from './telephone';

let relay: FakeRelay;
test.beforeAll(async () => {
  relay = await startRelay();
});
test.afterEach(hangUp);
test.afterAll(async () => {
  await relay.close();
});

const done = async (p: Page) => {
  await expect(p.locator('.pass')).toHaveClass(/is-armed/);
  await p.locator('.pass').click();
};
const text = (p: Page) => p.locator('body').innerText();

test('online: three chains at once, a phone that comes back to its drawing, the show, another round', async ({ browser }, info) => {
  test.setTimeout(240_000);
  const use = (info.project as unknown as { use: Record<string, unknown> }).use;
  const names = ['Олена', 'Тарас', 'Іван'];
  const { phones, code } = await openTable(browser, use, relay, 'telephone', names);
  const [a, b] = [phones[0]!, phones[1]!];
  await breathe(a);
  await a.getByRole('button', { name: 'Почати' }).click();

  // Everybody draws something else.
  const tasks: string[] = [];
  for (const p of phones) {
    await expect(p.getByRole('heading', { name: 'Малюй' })).toBeVisible(SLOW);
    await openWork(p);
    tasks.push(((await p.locator('.tel-slip').innerText()) ?? '').trim());
  }
  expect(new Set(tasks).size).toBe(3);
  await scrawl(b, 0.2);
  await scrawl(b, 0.5);
  await b.waitForTimeout(900); // written at rest
  await b.reload();
  await expect(b.getByText(`Кімната ${code}`)).toBeVisible(SLOW);
  await b.getByRole('button', { name: 'Повернутися' }).click();
  await expect(b.locator('.reveal-pad')).toContainText('Продовжити', SLOW);
  await openWork(b);
  await expect(strokes(b)).toHaveCount(2);

  await scrawl(a, 0.4);
  // The own page does not wait for the room.
  await done(a);
  await expect(a.getByRole('heading', { name: /Готово \d\sіз\s3/ })).toBeVisible({ timeout: 1500 });
  await done(b);
  for (const p of [a, b]) await expect(p.getByText('Чекаємо: Іван')).toBeVisible(SLOW);
  await scrawl(phones[2]!, 0.1);
  await scrawl(phones[2]!, 0.4);
  await scrawl(phones[2]!, 0.7);
  await done(phones[2]!);

  // Now everybody puts somebody else's drawing into words, and sees nothing of the task.
  const seen: number[] = [];
  for (const [i, p] of phones.entries()) {
    await expect(p.getByRole('heading', { name: 'Пиши, що бачиш' })).toBeVisible(SLOW);
    await openWork(p);
    await expect.poll(() => strokes(p).count(), SLOW).toBeGreaterThan(0);
    seen.push(await strokes(p).count());
    for (const task of tasks) expect(await text(p)).not.toContain(task);
    await p.getByRole('textbox', { name: 'Що тут намальовано?' }).fill(`Це намалював не ${names[i]}`);
    await done(p);
  }
  expect(seen).toEqual([3, 1, 2]);
  for (const p of phones) {
    await expect(p.getByRole('heading', { name: 'Малюй' })).toBeVisible(SLOW);
    await openWork(p);
    await expect(p.locator('.tel-slip')).toContainText('Це намалював не');
    await scrawl(p, 0.3);
    await done(p);
  }

  // The admin leads, the others see the same.
  for (const p of phones) await expect(p.getByRole('heading', { name: 'Усе готово' })).toBeVisible(SLOW);
  await expect(b.getByText('Далі веде адмін.')).toBeVisible();
  await breathe(a);
  await a.getByRole('button', { name: 'Показати, що вийшло' }).click(SLOW);
  for (const p of phones) {
    await expect(p.locator('.tel-slip').first()).toContainText(tasks[0]!, SLOW);
    await expect(p.getByText(/Ланцюжок 1\sіз\s3/)).toBeVisible();
    await expect(strokes(p)).toHaveCount(1, SLOW);
  }
  for (let i = 0; i < 2; i++) {
    await breathe(a);
    await a.getByRole('button', { name: 'Далі' }).click(SLOW);
  }
  await expect(b.getByRole('button', { name: 'Далі' })).toHaveCount(0);
  await breathe(a);
  await a.getByRole('button', { name: 'Далі' }).click(SLOW);
  for (const p of phones) await expect(p.getByRole('heading', { name: 'Стало' })).toBeVisible(SLOW);
  await breathe(a);
  await a.getByRole('button', { name: 'Меню гри' }).click();
  await a.locator('.sheet').getByRole('button', { name: 'Далі кожен гортає сам' }).click();

  // Each phone leafs on its own, and every drawing is there.
  await expect(b.getByRole('button', { name: 'Наступний ланцюжок' })).toBeVisible(SLOW);
  await b.getByRole('button', { name: 'Наступний ланцюжок' }).click();
  await expect(b.getByText(/Ланцюжок 2\sіз\s3/)).toBeVisible();
  await expect(b.locator('.tel-slip').first()).toContainText(tasks[1]!);
  await expect(b.locator('.tel-thumb').first().locator('path.line[pathLength]')).toHaveCount(2, SLOW);
  await expect(a.getByText(/Ланцюжок 1\sіз\s3/)).toBeVisible();
  await breathe(a);
  await a.getByRole('button', { name: 'Ще раунд' }).click(SLOW);
  for (const p of phones) await expect(p.getByRole('heading', { name: 'Малюй' })).toBeVisible(SLOW);
});
