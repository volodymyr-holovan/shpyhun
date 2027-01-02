// Renders public/preview-en.jpg (1200×630), the picture chats show next to the address: the app's own
// menu, so it always looks like the app, with the English names of the games, for a link goes to people of
// any language. Run after changing the menu, a game's drawing or the list of
// games, with the dev server up: node scripts/render-web-assets.mjs [http://localhost:5173/]
// The icons come from scripts/render-icons.mjs.
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';

const browser = await chromium.launch({ channel: 'chrome', args: ['--disable-lcd-text'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, locale: 'uk-UA' });
await page.goto(process.argv[2] ?? 'http://localhost:5173/');
await page.waitForSelector('.screen--menu .game-tile');
await page.addStyleTag({ content: '.games-top{display:none!important}.menu__games,.screen--menu{--screen:630px!important}.game-tile__players{display:none!important}.game-tile__name{font-size:56px!important}' });
// In English the games still stand in grey: the names alone are changed.
const count = await page.evaluate(async () => {
  const { shell } = await import('/src/i18n/en.ts');
  const tiles = [...document.querySelectorAll('.game-tile')];
  for (const tile of tiles) {
    const id = [...tile.classList].map((c) => c.replace('game-tile--', '')).find((c) => c in shell);
    tile.querySelector('.game-tile__name').textContent = shell[id].title;
  }
  return document.fonts.ready.then(() => tiles.length);
});
writeFileSync('public/preview-en.jpg', await page.screenshot({ type: 'jpeg', quality: 86 }));
await browser.close();
console.log(`${count} games`);
