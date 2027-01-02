/**
 * The public web version (docs/research/growth.md §6): room links, sharing, the home-screen hint, the
 * frame guard, and the production build served from a subfolder as on GitHub Pages, with every
 * request to the host recorded.
 */
import { test, expect, type Browser, type BrowserContext, type Page, type TestInfo } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import type { AddressInfo } from 'node:net';
import { redirectRelays, startRelay, type FakeRelay } from './relay';
import { breathe, openSpy } from './helpers';

const SLOW = { timeout: 30_000 };
const CODE = 'A7K3M';
/** A room of a version before 1.6.1: twelve digits. */
const OLD_CODE = '482109375512';
const OLD_LOOK = '4821-0937-5512';
const NOT_FOUND = 'Кімнату не знайдено. Перевір код.';

/** Like GitHub Pages: static files under /shpyhun/, and nothing else on the host. */
interface Host {
  url: string;
  /** Every request: method, full URL, all headers and the body. */
  log: string[];
  /** Replaces the text of a served file (a newer release). */
  patch: Map<string, (s: string) => string>;
  /** Holds a file back for so many ms. */
  delay: Map<string, number>;
  /** The same build once more under beta/, as the test version (docs/RELEASING.md). */
  beta: boolean;
  close(): void;
}
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.m4a': 'audio/mp4', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const VERSION = (JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version;
/** The folder playwright.config.ts builds into. */
const BUILD = process.env.E2E_PORT ? `node_modules/.tmp/dist-${process.env.E2E_PORT}` : 'dist';

async function pagesHost(dir = BUILD): Promise<Host> {
  const host = { beta: false };
  const log: string[] = [];
  const patch: Host['patch'] = new Map();
  const delay: Host['delay'] = new Map();
  const server: Server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      log.push(`${req.method} ${req.url} ${JSON.stringify(req.headers)} ${Buffer.concat(chunks).toString()}`);
      const path = new URL(req.url ?? '/', 'http://x').pathname;
      const test = host.beta && path.startsWith('/shpyhun/beta/');
      const rel = path.startsWith('/shpyhun/') ? normalize(decodeURIComponent(path.slice(test ? 14 : 9)) || 'index.html') : '..';
      if (rel.startsWith('..')) return void res.writeHead(404).end();
      readFile(join(dir, rel)).then(
        (body) => {
          const p = patch.get(rel) ?? (test && rel.endsWith('.js') ? (js: string) => js.replaceAll(VERSION, VERSION.replace(/\d+$/, '50')) : undefined);
          const answer = () => res.writeHead(200, { 'content-type': TYPES[extname(rel)] ?? 'application/octet-stream', 'cache-control': 'max-age=600' }).end(p ? p(body.toString('utf8')) : body);
          setTimeout(answer, delay.get(rel) ?? 0);
        },
        () => res.writeHead(404).end(),
      );
    });
  });
  await new Promise<void>((r) => server.listen(0, 'localhost', r));
  return Object.assign(host, {
    url: `http://localhost:${(server.address() as AddressInfo).port}/shpyhun/`,
    log,
    patch,
    delay,
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  });
}

let relay: FakeRelay;
test.beforeAll(async () => {
  relay = await startRelay();
});
test.afterAll(async () => {
  await relay.close();
});

/** A phone whose sockets go to the fake relay and whose share sheet keeps the text in window.__shared. */
async function phone(browser: Browser, info: TestInfo): Promise<BrowserContext> {
  const { use } = info.project as unknown as { use: Record<string, unknown> };
  const context = await browser.newContext({ ...use, bypassCSP: true, serviceWorkers: 'block' });
  await redirectRelays(context, relay.port);
  await fakeShare(context);
  return context;
}
async function fakeShare(target: BrowserContext | Page): Promise<void> {
  await target.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: async (d: ShareData) => void ((window as unknown as { __shared: ShareData }).__shared = d) });
  });
}
const shared = (page: Page) => page.evaluate(() => (window as unknown as { __shared?: ShareData }).__shared?.text ?? '');

/** No code in the address bar, nor in the history entry's state. */
async function expectStripped(page: Page): Promise<void> {
  expect(await page.evaluate(() => location.href + JSON.stringify(history.state))).not.toMatch(/#|A7K3M|4821/);
}

for (const [game, title] of [['spy', 'Шпигуна'], ['bunker', 'Бункера'], ['mafia', 'Мафії']] as const) {
  test(`a shared ${game} link takes a second phone into the lobby with one tap; the host sees only file requests`, async ({ browser }, info) => {
    test.setTimeout(120_000);
    const host = await pagesHost();
    const a = await (await phone(browser, info)).newPage();
    await a.goto(host.url);
    await a.locator(`.game-tile--${game}`).click();
    await a.getByRole('button', { name: 'Грати з різних пристроїв' }).click();
    await a.locator('#online-name').fill('Секретна Олена');
    await a.getByRole('button', { name: 'Створити кімнату' }).click();
    const code = ((await a.locator('.online-code-hero').textContent(SLOW)) ?? '').trim();
    await a.getByRole('button', { name: 'Поділитися', exact: true }).click();
    const text = await shared(a);
    expect(text).toBe(`Код кімнати «${title}»: ${code}\nhttps://games.example/shpyhun/#r=${code}&g=${game}`);

    const b = await (await phone(browser, info)).newPage();
    await b.goto(text.split('\n')[1]!.replace('https://games.example/shpyhun/', host.url));
    await expect(b.locator('#online-code')).toHaveValue(code);
    expect(await b.evaluate(() => location.href)).toBe(host.url);
    // Nothing happens by itself: the join waits for the tap.
    await b.waitForTimeout(1500);
    expect(await b.evaluate(() => (window as unknown as { __hosts?: string[] }).__hosts ?? [])).toEqual([]);
    await b.getByRole('button', { name: 'Приєднатися' }).click();
    await expect(b.locator('.people__row')).toHaveCount(2, SLOW);
    await expect(a.locator('.people__row')).toHaveCount(2, SLOW);

    expect(host.log.length).toBeGreaterThan(5);
    for (const line of host.log) {
      expect(line).toMatch(/^GET \/shpyhun\/[\w./-]* /);
      expect(line).not.toContain(code);
      expect(decodeURIComponent(line.replace(/%(?![0-9A-Fa-f]{2})/g, '%25'))).not.toContain('Олена');
    }
    for (const p of [a, b]) await p.context().close();
    host.close();
  });
}

test('a link opens the join screen; back leads to the game and the menu; a reload forgets it', async ({ page }) => {
  await page.goto(`/#r=${OLD_CODE}&g=spy`);
  await expect(page.locator('#online-code')).toHaveValue(OLD_LOOK);
  await page.goto('about:blank');
  await page.goto(`/#r=${CODE}&g=spy`);
  await expect(page.locator('#online-code')).toHaveValue(CODE);
  await expectStripped(page);
  await page.goBack();
  await expect(page.locator('.screen--home')).toBeVisible();
  await page.goBack();
  await expect(page.locator('.screen--menu')).toBeVisible();
  await page.reload();
  await expect(page.locator('.screen--menu')).toBeVisible();
});

test('damaged links show the normal join errors', async ({ page }) => {
  for (const bad of ['123', 'A7K3', 'A7K3MMM', '4821093755121234', OLD_LOOK]) {
    await page.goto('about:blank');
    await page.goto(`/#r=${bad}&g=bunker`);
    await expect(page.getByRole('alert')).toHaveText('У коді щонайменше 5 літер і цифр.');
    await expect(page.locator('#online-code')).toHaveValue('');
    await expectStripped(page);
  }
  for (const bad of [`#r=${CODE}&g=chess`, `#r=${CODE}`, `#r=${CODE}&g=spy&x=${'9'.repeat(5000)}`, '#r=٤٨٢١٠٩٣٧٥٥١٢&g=spy']) {
    await page.goto('about:blank');
    await page.goto(`/${bad}`);
    await expect(page.locator('.screen--menu')).toBeVisible();
    await expect(page.getByRole('alert')).toContainText(NOT_FOUND);
    await expectStripped(page);
  }
  await page.getByRole('button', { name: 'Закрити' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('a link never interrupts an unfinished round without asking', async ({ page }) => {
  await page.goto('/');
  await openSpy(page);
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await page.getByRole('button', { name: /Роздати/ }).click();
  await expect(page.locator('.reveal-pad')).toBeVisible();
  // Over the running round, in the same tab (an installed web app, a pasted address).
  await page.evaluate((h) => (location.hash = h), `r=${CODE}&g=bunker`);
  const ask = page.getByRole('alertdialog');
  await expect(ask).toContainText('Приєднатися до кімнати?');
  await expect(ask).toContainText('незавершена гра «Шпигун»');
  await expectStripped(page);
  await expect(page.locator('.course__said')).toBeVisible();
  await ask.getByRole('button', { name: 'Повернутися до гри' }).click();
  await expect(page.locator('.reveal-pad')).toBeVisible();

  // The same from a fresh start: the join, and the round is still there.
  await page.goto('about:blank');
  await page.goto(`/#r=${CODE}&g=bunker`);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Приєднатися' }).click();
  await expect(page.locator('#online-code')).toHaveValue(CODE);
  await page.goto('/');
  await expect(page.locator('.game-tile--spy')).toContainText('Незавершена гра');
  await expect(page.locator('.game-tile--spy')).toHaveAccessibleName('Шпигун. Незавершена гра.');
});

test('a link to another room asks before the room this phone is in is left', async ({ browser }, info) => {
  test.setTimeout(90_000);
  const context = await phone(browser, info);
  const page = await context.newPage();
  await page.goto('/');
  await openSpy(page);
  await page.getByRole('button', { name: 'Грати з різних пристроїв' }).click();
  await page.getByRole('button', { name: 'Створити кімнату' }).click();
  await expect(page.locator('.people__row')).toHaveCount(1, SLOW);
  const mine = ((await page.locator('.online-code-hero').textContent()) ?? '').trim();
  const ask = page.getByRole('alertdialog');

  // Its own link: nothing to ask.
  await page.evaluate((h) => (location.hash = h), `r=${mine}&g=spy`);
  await page.waitForTimeout(800);
  await expect(ask).toHaveCount(0);
  await expect(page.locator('.people__row')).toHaveCount(1);

  // After a reload the room waits to be resumed; a link to another game's room asks too.
  await page.waitForTimeout(1500);
  await page.goto('about:blank');
  await page.goto(`/#r=${CODE}&g=bunker`);
  await expect(ask).toContainText(`ще в кімнаті ${mine} («Шпигун»)`);
  await ask.getByRole('button', { name: 'Повернутися до гри' }).click();
  await page.getByRole('button', { name: `Повернутися в кімнату ${mine}` }).click();
  await expect(page.locator('.people__row')).toHaveCount(1, SLOW);

  // Live again: joining leaves it and fills in the new code.
  await page.evaluate((h) => (location.hash = h), `r=${CODE}&g=spy`);
  await ask.getByRole('button', { name: 'Приєднатися' }).click();
  await expect(page.locator('#online-code')).toHaveValue(CODE, SLOW);
  await context.close();
});

test('«Приєднатися» is always there: it leads to the field, then says what is wrong with the code', async ({ page }) => {
  for (const game of ['spy', 'mafia', 'bunker']) {
    await page.goto('/');
    await page.locator(`.game-tile--${game}`).click();
    await page.getByRole('button', { name: 'Грати з різних пристроїв' }).click();
    const join = page.getByRole('button', { name: 'Приєднатися' });
    const field = page.locator('#online-code');
    await expect(join).toBeInViewport({ ratio: 1 });
    await join.click();
    await expect(field).toBeFocused();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await field.pressSequentially('ав3');
    await expect(field).toHaveValue('AB3');
    await join.click();
    await expect(page.getByRole('alert')).toHaveText('У коді щонайменше 5 літер і цифр.');
    await expect(field).toBeFocused();
  }
});

test('a code of another game\'s room, typed in the wrong game, leads into that room', async ({ browser }, info) => {
  test.setTimeout(90_000);
  const a = await (await phone(browser, info)).newPage();
  const b = await (await phone(browser, info)).newPage();
  for (const [p, game] of [[a, 'mafia'], [b, 'spy']] as const) {
    await p.goto('/');
    await p.locator(`.game-tile--${game}`).click();
    await p.getByRole('button', { name: 'Грати з різних пристроїв' }).click();
  }
  await a.getByRole('button', { name: 'Створити кімнату' }).click();
  const code = ((await a.locator('.online-code-hero').textContent(SLOW)) ?? '').trim();
  await b.locator('#online-name').fill('Тарас');
  await b.locator('#online-code').fill(code);
  await b.getByRole('button', { name: 'Приєднатися' }).click();
  await expect(b.getByText('Це кімната гри «Мафія»')).toBeVisible(SLOW);
  await expect(b.locator('.online-code-hero')).toHaveText(code, SLOW);
  await expect(b.locator('.people__row', { hasText: 'Тарас' })).toBeVisible(SLOW);
  await expect(a.locator('.people__row')).toHaveCount(2, SLOW);
  for (const p of [a, b]) await p.context().close();
});

test('a room link in an Android browser offers the installed app', async ({ page }, info) => {
  await page.goto(`/#r=${CODE}&g=mafia`);
  const app = page.getByRole('link', { name: 'Відкрити в застосунку' });
  await expect(page.locator('#online-code')).toHaveValue(CODE);
  if (info.project.name !== 'android-chrome') return void (await expect(app).toHaveCount(0));
  await expect(app).toHaveAttribute('href', /^intent:\/\/join\/#r=A7K3M&g=mafia#Intent;scheme=shpyhun;/);
  // Not on the ordinary way in.
  await page.reload();
  await page.locator('.game-tile--mafia').click();
  await page.getByRole('button', { name: 'Грати з різних пристроїв' }).click();
  await expect(page.locator('#online-code')).toBeVisible();
  await expect(app).toHaveCount(0);
});

test('everything is deleted only after the word has been written', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('kept', '1'));
  await page.locator('.screen--menu').getByRole('button', { name: 'Налаштування' }).click();
  await page.getByRole('button', { name: 'Скинути все' }).click();
  const box = page.getByRole('alertdialog');
  const yes = box.getByRole('button', { name: 'Скинути' });
  const word = box.getByRole('textbox');
  await expect(yes).toBeDisabled();
  for (const no of ['так', 'підтвердж', 'підтверджуюю']) {
    await word.fill(no);
    await expect(yes).toBeDisabled();
    await word.press('Enter');
    await expect(box).toBeVisible();
  }
  // Closed and opened again, it starts from nothing.
  await word.fill('підтверджую');
  await box.getByRole('button', { name: 'Скасувати' }).click();
  await page.getByRole('button', { name: 'Скинути все' }).click();
  await expect(word).toHaveValue('');
  await expect(yes).toBeDisabled();
  await word.fill(' Підтверджую ');
  await expect(yes).toBeEnabled();
  await breathe(page); // a click right after another one answers nothing
  await yes.click();
  await expect(page.locator('.screen--menu')).toBeVisible();
  await expect(page.getByText('Усе скинуто')).toBeVisible();
});

test('the test version: only for whoever has the testers’ code, and the way back', async ({ browser }) => {
  test.skip(/\.[5-9]\d$/.test(VERSION), 'on the branch `test` every build is one');
  const host = await pagesHost();
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(host.url);
  await page.locator('.screen--menu').getByRole('button', { name: 'Налаштування' }).click();
  await page.getByRole('button', { name: 'Код тестувальника' }).click();
  const sheet = page.getByRole('dialog');
  const go = sheet.getByRole('button', { name: 'Перейти на тестову версію' });
  await sheet.getByRole('textbox').fill('22222 2222');
  await expect(go).toBeDisabled();
  await sheet.getByRole('textbox').fill('22222 22222');
  await expect(sheet.getByRole('textbox')).toHaveValue('22222-22222');
  await go.click();
  await expect(sheet.getByText('Такий код не підходить.')).toBeVisible();
  expect(page.url()).toBe(host.url);

  // A tester, while there is no test version: the ordinary one, as for everybody.
  await page.evaluate(() => localStorage.setItem('shpyhun.channel', 'test'));
  await page.goto(`${host.url}privacy.html`);
  await page.goto(host.url);
  await expect(page.locator('.menu__games')).toBeVisible();
  expect(page.url()).toBe(host.url);

  // Once there is one, every start leads there, and a room link keeps its code.
  host.beta = true;
  await page.goto(`${host.url}privacy.html`);
  await page.goto(`${host.url}#r=A7K3M&g=bunker`);
  await expect(page.locator('#online-code')).toHaveValue('A7K3M');
  expect(page.url()).toBe(`${host.url}beta/`);
  expect(host.log.some((l) => l.includes('A7K3M'))).toBe(false);
  await page.goto(`${host.url}privacy.html`);
  await page.goto(host.url);
  await page.locator('.screen--menu').getByRole('button', { name: 'Налаштування' }).click();
  await expect(page.getByText(`Шпигун ${VERSION.replace(/\d+$/, '50')}`)).toBeVisible();
  await page.getByRole('button', { name: 'Повернутися до звичайної' }).click();
  await expect(page.locator('.menu__games')).toBeVisible();
  expect(page.url()).toBe(host.url);

  // Nobody else gets in by the address.
  await page.goto(`${host.url}beta/`);
  await expect(page.locator('.menu__games')).toBeVisible();
  expect(page.url()).toBe(host.url);
  await context.close();
  host.close();
});

test('the menu shares the plain address', async ({ page }) => {
  await fakeShare(page);
  await page.goto('/');
  const share = page.getByRole('button', { name: 'Поділитися іграми' });
  // On a phone the top of the menu has no room for it: there it is in the settings.
  if (!(await share.isVisible())) await page.getByRole('button', { name: 'Налаштування' }).click();
  await share.click();
  expect(await shared(page)).toMatch(/:\nhttps:\/\/games\.example\/shpyhun\/$/);
});

test('phones get one quiet home-screen line in Settings; iPhones a note by their own modules', async ({ page }, info) => {
  const ios = info.project.name === 'iphone-webkit';
  const android = info.project.name === 'android-chrome';
  await page.goto('/');
  await expect(page.getByText('як застосунок')).toHaveCount(0);
  await page.getByRole('button', { name: 'Налаштування' }).click();
  await expect(page.getByText('у Safari натисніть')).toHaveCount(ios ? 1 : 0);
  await expect(page.getByText('у меню Chrome')).toHaveCount(android ? 1 : 0);
  await page.goBack();
  await openSpy(page);
  await page.getByRole('button', { name: /^Набори/ }).click();
  await expect(page.locator('.lib-home__note')).toHaveCount(0);
  await page.getByRole('button', { name: 'Створити набір' }).click();
  await page.locator('.ed-add__input').fill('Дача');
  await page.locator('.ed-add__input').press('Enter');
  await page.goBack();
  await expect(page.getByRole('button', { name: 'Експорт' })).toBeVisible();
  await expect(page.locator('.lib-home__note')).toHaveCount(ios ? 1 : 0);
});

test('inside a frame there is no game, only a link out', async ({ page, baseURL }) => {
  await page.route('**/embedding-page', (r) => r.fulfill({ contentType: 'text/html', body: `<iframe src="${baseURL}/#r=${CODE}&g=spy" width="400" height="600"></iframe>` }));
  await page.goto('/embedding-page');
  const frame = page.frameLocator('iframe');
  await expect(frame.getByRole('link', { name: 'Відкрити гру в новій вкладці' })).toBeVisible();
  await expect(frame.locator('.screen, input, button')).toHaveCount(0);
});

/** The host gets a new release: another build of the same files, with a word in its title to tell it by. */
function release(host: Host, name: string, build: number): void {
  host.patch.set('sw.js', (s) => s.replace(/const VERSION = '\w+'/, `const VERSION = '${name}'`).replace(/const BUILD = \d+/, `const BUILD = ${build}`));
  host.patch.set('index.html', (s) => s.replace(/name="build" content="\d+"/, `name="build" content="${build}"`));
  host.patch.set('version.json', (s) => s.replace(/"build":\d+/, `"build":${build}`));
}
const LATER = Date.now() + 1e9;
/** Which build the page is (the title is in the words of the language, set by the app). */
const build = (page: Page) => page.locator('meta[name="build"]');
const LATER_ONE = new RegExp(`^(${LATER}|${LATER + 1})$`);

test('from a subfolder: plays offline, and a start after a new release shows the new version at once', async ({ browser }, info) => {
  test.skip(info.project.name === 'iphone-webkit', 'Playwright’s WebKit has no service workers');
  const host = await pagesHost();
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(host.url);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.reload();
  expect(await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL)).toBe(`${host.url}sw.js`);
  // The narrator, the portraits and the word lists are not part of the first download: they come on the page's request, once it is quiet.
  const media = () => page.evaluate(async () => (await (await caches.open((await caches.keys()).at(-1)!)).keys()).filter((r) => /\.(m4a|webp)$|\/words-/.test(r.url)).length);
  expect(await media()).toBe(0);
  await page.evaluate(() => navigator.serviceWorker.controller!.postMessage('media'));
  await expect.poll(media, { timeout: 20_000 }).toBeGreaterThan(90);
  await context.setOffline(true);
  await page.reload();
  await openSpy(page);
  await context.setOffline(false);

  release(host, 'next', LATER);
  await page.goto(host.url);
  await expect(build(page)).toHaveAttribute('content', String(LATER));
  // Nobody is asked anything, the address is clean, and the new copy takes over from the old one.
  await expect(page.locator('.menu__games')).toBeVisible();
  expect(page.url()).toBe(host.url);
  await expect(page.locator('.notice')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => caches.keys()), { timeout: 20_000 }).toEqual(['shpyhun-next']);
  // It has everything the old one had, without fetching it again.
  expect(await media()).toBeGreaterThan(90);
  const recordings = host.log.map((l) => l.split(' ')[1]!).filter((x) => x.endsWith('.m4a'));
  expect(recordings).toHaveLength(new Set(recordings).size);
  await context.setOffline(true);
  await page.reload();
  await expect(build(page)).toHaveAttribute('content', String(LATER));
  await openSpy(page);
  await context.close();
  host.close();
});

test('a new release: a room link keeps its code on the way to the new version', async ({ browser }, info) => {
  test.skip(info.project.name === 'iphone-webkit', 'Playwright’s WebKit has no service workers');
  const host = await pagesHost();
  const context = await browser.newContext();
  let page = await context.newPage();
  await page.goto(host.url);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.close();
  release(host, 'next', LATER);
  page = await context.newPage();
  await page.goto(`${host.url}#r=A7K3M&g=bunker`);
  await expect(build(page)).toHaveAttribute('content', String(LATER));
  await expect(page.locator('#online-code')).toHaveValue('A7K3M');
  expect(page.url()).toBe(host.url);
  expect(host.log.some((l) => l.includes('A7K3M'))).toBe(false);
  await context.close();
  host.close();
});

test('a new release never interrupts: a player who has started stays, the page out of sight gives way', async ({ browser }, info) => {
  test.skip(info.project.name === 'iphone-webkit', 'Playwright’s WebKit has no service workers');
  const host = await pagesHost();
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(host.url);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.reload();
  release(host, 'next', LATER);
  // A slow line: the answer comes after the first tap.
  host.delay.set('version.json', 1500);
  await page.reload();
  await openSpy(page);
  // The new copy is complete, and waits.
  await expect.poll(() => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting), { timeout: 20_000 }).toBe(true);
  await page.waitForTimeout(1500);
  await expect(build(page)).not.toHaveAttribute('content', LATER_ONE);
  const hide = (hidden: boolean) =>
    page.evaluate((h) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  await hide(true);
  await page.waitForTimeout(500);
  await hide(false);
  await expect(build(page)).not.toHaveAttribute('content', LATER_ONE);
  await expect(page.locator('.home--spy')).toBeVisible();
  // On the menu nothing is lost.
  await page.goBack();
  await expect(page.locator('.menu__games')).toBeVisible();
  await hide(true);
  await expect(build(page)).toHaveAttribute('content', String(LATER), { timeout: 10_000 });
  await context.close();
  host.close();
});

test('a server that contradicts itself, or a line that breaks, never sends a page round in circles', async ({ browser }, info) => {
  test.skip(info.project.name === 'iphone-webkit', 'Playwright’s WebKit has no service workers');
  const host = await pagesHost();
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(host.url);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.reload();
  let loads = 0;
  page.on('framenavigated', () => loads++);
  // Halfway through a release: the number is new, the page is still the old one.
  host.patch.set('version.json', (s) => s.replace(/"build":\d+/, `"build":${LATER}`));
  await page.reload();
  await expect(page.locator('.menu__games')).toBeVisible();
  await page.waitForTimeout(1500);
  expect(loads).toBe(1);
  // The new page is there, but its script does not arrive.
  release(host, 'next', LATER + 1);
  host.patch.set('index.html', (s) => s.replace(/name="build" content="\d+"/, `name="build" content="${LATER + 1}"`).replace(/assets\/index-[\w-]+\.js/, 'assets/index-gone.js'));
  await page.reload();
  await expect(page.locator('.menu__games')).toBeVisible();
  await page.waitForTimeout(1500);
  expect(loads).toBe(2);
  await expect(build(page)).not.toHaveAttribute('content', LATER_ONE);
  await context.close();
  host.close();
});

test('a build with online Mafia turned off: a Mafia link ends in the normal error, and chats get the preview', async ({ browser }, info) => {
  test.skip(info.project.name !== 'desktop-chrome', 'one browser is enough for a second build');
  test.setTimeout(120_000);
  const dir = info.outputPath('release-build');
  const env: NodeJS.ProcessEnv = { ...process.env, VITE_PUBLIC_URL: 'https://games.example/shpyhun' };
  env['VITE_MAFIA_ONLINE'] = '0';
  execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', dir, '--logLevel', 'error'], { env });
  const html = await readFile(join(dir, 'index.html'), 'utf8');
  expect(html).toContain('<meta property="og:image" content="https://games.example/shpyhun/preview-en.jpg" />');
  expect(html, 'a link is read by people of any language').not.toMatch(/[Ѐ-ӿ]/);
  expect(html).not.toContain('<!--');
  const host = await pagesHost(dir);
  const page = await browser.newPage();
  await page.goto(`${host.url}#r=${CODE}&g=mafia`);
  await expect(page.getByRole('alert')).toContainText(NOT_FOUND);
  await expect(page.locator('.screen--menu')).toBeVisible();
  await page.locator('.game-tile--mafia').click();
  await expect(page.locator('.screen--mafia-home')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Грати з різних пристроїв' })).toHaveCount(0);
  await page.goto('about:blank');
  await page.goto(`${host.url}#r=${CODE}&g=spy`);
  await expect(page.locator('#online-code')).toHaveValue(CODE);
  await page.close();
  host.close();
});

test('after a link was answered, back still walks through the app and never leaves it early', async ({ page }) => {
  await page.goto('/');
  await openSpy(page);
  await page.getByRole('button', { name: 'Нова гра' }).click();
  await page.getByRole('button', { name: /Роздати/ }).click();
  await expect(page.locator('.reveal-pad')).toBeVisible();
  await page.goto('about:blank');
  await page.goto(`/#r=${CODE}&g=bunker`);
  // The question is the only layer over the menu: it closes and the join screen opens in one go.
  await page.getByRole('alertdialog').getByRole('button', { name: 'Приєднатися' }).click();
  await expect(page.locator('#online-code')).toHaveValue(CODE);
  for (let i = 0; i < 2; i++) {
    // Twice more over the running app: each link replaces the screen, none piles up.
    await breathe(page);
    await page.evaluate((h) => (location.hash = h), `r=${CODE}&g=bunker`);
    await page.getByRole('alertdialog').getByRole('button', { name: 'Приєднатися' }).click();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
  }
  await page.goBack();
  await expect(page.locator('.screen--bunker-home, .game-bunker .screen').first()).toBeVisible();
  await expect(page.locator('#online-code')).toHaveCount(0);
  await page.goBack();
  await expect(page.locator('.screen--menu')).toBeVisible();
});
