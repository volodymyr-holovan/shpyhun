// Renders public/preview.jpg (1200×630), the picture chats show next to the address: the app's own
// menu, so it always looks like the app. Run after changing the menu, a game's drawing or the list of
// games, with the dev server up: node scripts/render-web-assets.mjs [http://localhost:5173/]
// The icons come from scripts/render-icons.mjs.
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';

const browser = await chromium.launch({ channel: 'chrome', args: ['--disable-lcd-text'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto(process.argv[2] ?? 'http://localhost:5173/');
await page.waitForSelector('.screen--menu .game-tile');
await page.addStyleTag({ content: '.menu__tools{display:none!important}.game-tile__name{font-size:76px!important}.game-tile__art{width:46%!important}.game-tile__players{display:none!important}.game-tile--artist .game-tile__art{top:20px!important}' });
await page.evaluate(() => document.fonts.ready);
writeFileSync('public/preview.jpg', await page.screenshot({ type: 'jpeg', quality: 86 }));
await browser.close();
console.log('ok');
