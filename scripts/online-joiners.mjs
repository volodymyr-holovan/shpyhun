// Headless "phones" that join an online room over the real public relays, for the device checks
// (node scripts/android-e2e.mjs online <game>). Serves a built app (its dist/) and opens one browser
// context per player; each joins by code and opens and hides its own card whenever it is dealt one.
// Usage: node scripts/online-joiners.mjs <spy|mafia|bunker> <code> <players> [appRoot]
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const [game, code, count, root = process.cwd()] = process.argv.slice(2);
const PORT = 4190;
const server = await preview({ root, preview: { port: PORT, strictPort: true }, logLevel: 'error' });
const browser = await chromium.launch({ channel: 'chrome' });
const stop = async () => {
  await browser.close().catch(() => {});
  await server.close().catch(() => {});
  process.exit(0);
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);

async function phone(i) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const p = await context.newPage();
  await p.goto(`http://localhost:${PORT}/`);
  await p.locator(`.game-tile--${game}`).click();
  await p.getByRole('button', { name: 'Грати з різних телефонів' }).click();
  await p.locator('#online-code').fill(code);
  await p.getByRole('button', { name: 'Приєднатися' }).click();
  await p.locator('.people__row').first().waitFor({ timeout: 60_000 });
  console.log(`joiner ${i}: in the room`);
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
