// Headless "phones" that join an online room over the real public relays, for the device checks
// (node scripts/android-e2e.mjs online <game>). Serves a built app (its dist/) and opens one browser
// context per player, in turn an iPhone (WebKit) that opens the room link, a computer whose player types
// the code on a Ukrainian keyboard, and an Android phone that types it as it is. Each opens and hides its
// own card whenever it is dealt one.
// Usage: node scripts/online-joiners.mjs <spy|mafia|bunker|justone|codenames|balderdash|fibs> <code> <players> [appRoot]
import { chromium, devices, webkit } from '@playwright/test';
import { preview } from 'vite';

const [game, code, count, root = process.cwd()] = process.argv.slice(2);
const PORT = 4191; // not 4190: browsers keep a list of ports they refuse, and WebKit waits forever
const server = await preview({ root, preview: { port: PORT, strictPort: true }, logLevel: 'error' });
const chrome = await chromium.launch({ channel: 'chrome' });
const safari = await webkit.launch();
const stop = async () => {
  await Promise.all([chrome.close(), safari.close()].map((c) => c.catch(() => {})));
  await server.close().catch(() => {});
  process.exit(0);
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);

const cyrillic = (s) => s.toLowerCase().replace(/[a-z]/g, (l) => 'авсекмртх'['abcekmptx'.indexOf(l)]);
const KINDS = [
  { name: 'iPhone, link', browser: safari, use: devices['iPhone 13'] },
  { name: 'computer, Ukrainian keyboard', browser: chrome, use: { viewport: { width: 1366, height: 768 } }, typed: cyrillic },
  { name: 'Android, code', browser: chrome, use: devices['Pixel 7'], typed: (s) => s },
];

async function phone(i) {
  const kind = KINDS[(i - 1) % KINDS.length];
  const context = await kind.browser.newContext({ ...kind.use, locale: 'uk-UA', serviceWorkers: 'block' });
  const p = await context.newPage();
  if (kind.typed) {
    await p.goto(`http://localhost:${PORT}/`);
    await p.locator(`.game-tile--${game}`).click();
    await p.getByRole('button', { name: 'Грати з різних пристроїв' }).click();
    await p.locator('#online-code').pressSequentially(kind.typed(code));
  } else await p.goto(`http://localhost:${PORT}/#r=${code}&g=${game}`);
  await p.getByRole('button', { name: 'Приєднатися' }).click();
  const wires = [];
  p.on('websocket', (s) => {
    wires.push(`+${s.url().slice(6)}`);
    s.on('close', () => wires.push(`-${s.url().slice(6)}`));
    s.on('framereceived', (f) => wires.length < 60 && !/^\["(EVENT|EOSE)/.test(String(f.payload)) && wires.push(`${s.url().slice(6, 20)}: ${String(f.payload).slice(0, 120)}`));
  });
  await p
    .locator('.people__row')
    .first()
    .waitFor({ timeout: 60_000 })
    .catch(async () => {
      throw new Error(`not in the room; its page says: ${(await p.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 200)}; ${wires.join(' | ')}`);
    });
  console.log(`joiner ${i} (${kind.name}): in the room`);
  for (;;) {
    const pad = p.locator('.reveal-pad').first();
    if (await pad.isVisible().catch(() => false)) {
      await p.waitForTimeout(800);
      await pad.click({ timeout: 3000 }).catch(() => {});
      await p.waitForTimeout(1500);
      await p.getByRole('button', { name: 'Сховати' }).click({ timeout: 3000 }).catch(() => {});
    }
    await p.waitForTimeout(700);
  }
}

for (let i = 1; i <= Number(count); i++) phone(i).catch((e) => console.log(`joiner ${i}: ${String(e).split('\n')[0]}`));
