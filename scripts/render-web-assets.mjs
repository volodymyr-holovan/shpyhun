// Renders the web version's pictures from the app's own art: PNG icons and the apple-touch-icon from
// public/icon*.svg, and public/preview.jpg (1200×630), the picture chats show next to the address.
// Run after changing the icon, the posters or the games: node scripts/render-web-assets.mjs
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';

const browser = await chromium.launch({ channel: 'chrome', args: ['--disable-lcd-text'] });
const page = await browser.newPage();
const svg = (file, px) => readFileSync(`public/${file}`, 'utf8').replace('<svg ', `<svg width="${px}" height="${px}" style="display:block" `);

for (const [out, src, px] of [
  ['icon-192.png', 'icon.svg', 192],
  ['icon-512.png', 'icon.svg', 512],
  ['icon-maskable-192.png', 'icon-maskable.svg', 192],
  ['icon-maskable-512.png', 'icon-maskable.svg', 512],
  // iOS cuts the corners itself and paints transparency black: the full-bleed square.
  ['icon-180.png', 'icon-maskable.svg', 180],
]) {
  await page.setViewportSize({ width: px, height: px });
  await page.setContent(`<body style="margin:0;background:transparent">${svg(src, px)}</body>`);
  writeFileSync(`public/${out}`, await page.screenshot({ omitBackground: true }));
}

const data = (file, type) => `data:${type};base64,${readFileSync(file).toString('base64')}`;
const font = (family, file, weight) => `@font-face{font-family:'${family}';font-weight:${weight};src:url(${data(file, 'font/woff2')}) format('woff2')}`;
const core = 'src/core/assets/fonts';
const mafia = 'src/games/mafia/assets';

// The four menu posters, pinned up side by side in each game's own look (the games' theme.css).
const html = `<!doctype html><html lang="uk"><style>
${font('SofiaC', `${core}/sofia-cyr.woff2`, '700 1000')}${font('SofiaL', `${core}/sofia-lat.woff2`, '700 1000')}
${font('GeoC', `${core}/geologica-cyr.woff2`, '400 800')}${font('GeoL', `${core}/geologica-lat.woff2`, '400 800')}
${font('PlayC', `${mafia}/fonts/playfair-cyr.woff2`, '400 900')}
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;background:#101113;color:#ebe6da;font-family:GeoC,GeoL;position:relative;overflow:hidden}
.poster{position:absolute;overflow:hidden;border-radius:4px}
.name{font:900 190px/.84 SofiaC,SofiaL;letter-spacing:-.01em;text-transform:uppercase}
.label{font-weight:600;font-size:20px;letter-spacing:.1em;text-transform:uppercase}
.spy{left:56px;top:56px;width:560px;height:262px;overflow:visible}
.spy .label{display:inline-block;background:#1f2024;color:#aaa69e;padding:15px 24px 0;height:46px;border-radius:4px 4px 0 0}
.spy .folder{height:216px;background:#1f2024;border-radius:0 4px 4px 4px;padding:26px 28px}
.spy .name{font-size:176px;padding-top:10px}
.mafia{right:56px;top:56px;width:500px;height:262px;background:#0b0f14}
.mafia img{width:100%;height:100%;object-fit:cover;object-position:50% 35%}
.mafia::after{content:'';position:absolute;inset:0;background:linear-gradient(to bottom,rgba(11,15,20,0) 45%,rgba(11,15,20,.92))}
.mafia b{position:absolute;z-index:1;left:26px;bottom:28px;font:900 112px/.9 PlayC;text-transform:uppercase;color:#e9dfca}
.bunker{left:60px;top:348px;width:552px;height:222px;background:#262219;transform:rotate(-1.2deg);padding:20px 28px;color:#ede5d3}
.bunker .label{padding:0 0 10px 30px;border-bottom:4px double #91897b;color:#b0a796;font-size:17px}
.bunker i{position:absolute;left:26px;top:21px;width:18px;height:18px;border-radius:50%;background:#101113}
.bunker .name{font-size:148px;padding-top:18px}
.tlumach{right:56px;top:346px;width:500px;height:228px;background:#173a30;color:#f1ead8;padding:24px 28px}
.tlumach .name{font-size:138px;line-height:.86;text-transform:none}
.tlumach u{position:relative;text-decoration:none}
.tlumach u::after{content:'';position:absolute;left:50%;top:.12em;width:.055em;height:.15em;background:currentColor;transform:rotate(32deg)}
.tlumach .def{margin-top:16px;font-size:20px;color:#c3cdbb}
</style><body>
<div class="poster spy"><span class="label">Цілком таємно</span><div class="folder"><p class="name">Шпигун</p></div></div>
<div class="poster mafia"><img src="${data(`${mafia}/cards/back.webp`, 'image/webp')}" alt=""><b>Мафія</b></div>
<div class="poster bunker"><i></i><p class="label">Облікова картка</p><p class="name">Бункер</p></div>
<div class="poster tlumach"><p class="name">тлум<u>а</u>ч</p><p class="def"><i>ч.</i> Той, хто пояснює слово, не називаючи його.</p></div>
</body></html>`;
await page.setViewportSize({ width: 1200, height: 630 });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
writeFileSync('public/preview.jpg', await page.screenshot({ type: 'jpeg', quality: 86 }));
await browser.close();
console.log('ok');
