// Every icon and launch picture of the app, from one drawing: the white crow (src/games/spy/crow.ts),
// close up on the icon and whole on the launch screens. Writes public/icon*.svg and .png, the Android
// adaptive icon, its splash drawing and the launcher PNGs for Android 7, and the iOS icon and splash.
// Run after changing the crow or the colours: node scripts/render-icons.mjs
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { slit } from '../src/core/ui/papercut.ts';
import { BODY, FEET, HEADS, WING, eye } from '../src/games/spy/crow.ts';

const GROUND = '#1d6b5a';
const PAPER = '#fbf5e6';

const cut = (strokes) => strokes.map((s) => slit(...s)).join('');
const { d: HEAD, cuts, eye: EYE } = HEADS.ahead;
/**
 * Fewer and wider slits than in the game: they must hold at 48 px. They are holes (even-odd), so the
 * one-colour icon of Android 13 keeps them, and no slit may cross the seam where body and head overlap.
 */
const NEAR = {
  body: BODY + FEET + cut([[15, -61, -88, 0, 6.6, -0.05], [27, -57, -60, -13.5, 6, -0.1], [30, -42, -31, -22, 5, -0.13]]),
  head: HEAD + cut([[50.5, -92.8, 76, -89.4, 2.4, 0.05], [46.5, -101, 45.4, -85, 2.6, 0.12]]) + eye(EYE, 3.8),
  paint: '',
};
/** On the launch screens it is as big as in the game and always on its own ground: the slits are paint. */
const WHOLE = { body: BODY + FEET, head: HEAD, paint: cut(WING) + cut(cuts) + eye(EYE) };

/** It looks left, as on the start screen. */
const crow = (x, y, s, { body, head, paint }) =>
  `<g fill="${PAPER}" fill-rule="evenodd" transform="translate(${x} ${y}) scale(${-s} ${s})"><path d="${body}"/><path d="${head}"/>${paint && `<path fill="${GROUND}" fill-rule="nonzero" d="${paint}"/>`}</g>`;
const svg = (inner, ground = `<rect width="512" height="512" fill="${GROUND}"/>`) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${ground}${inner}</svg>\n`;

const CLOSE = crow(428, 598, 4.55, NEAR);
const square = svg(CLOSE);
const icon = svg(CLOSE, `<clipPath id="c"><rect width="512" height="512" rx="104"/></clipPath><g clip-path="url(#c)"><rect width="512" height="512" fill="${GROUND}"/>`).replace('</svg>', '</g></svg>');
// Everything that matters stays inside the circle a launcher may cut (80 % of the width).
const maskable = svg(crow(410, 571, 4.1, NEAR));
writeFileSync('public/icon.svg', icon);
writeFileSync('public/icon-maskable.svg', maskable);

/* ───────────── Android ───────────── */

const res = 'android/app/src/main/res';
const vectorPath = (d, color, rule) => `
        <path android:fillColor="${color.toUpperCase()}" android:fillType="${rule}" android:pathData="${d}" />`;
const vector = (note, x, y, s, { body, head, paint }) => `<?xml version="1.0" encoding="utf-8"?>
<!-- ${note} Written by scripts/render-icons.mjs. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="512"
    android:viewportHeight="512">
    <group android:translateX="${x}" android:translateY="${y}" android:scaleX="${-s}" android:scaleY="${s}">${vectorPath(body, PAPER, 'evenOdd')}${vectorPath(head, PAPER, 'evenOdd')}${paint && vectorPath(paint, GROUND, 'nonZero')}
    </group>
</vector>
`;
// A launcher shows the middle 72 of the 108 dp.
writeFileSync(`${res}/drawable/ic_launcher_foreground.xml`, vector('The white crow, close up.', 358.7, 466, 2.733, NEAR));
// The system cuts the splash picture to a circle of two thirds: the whole bird stands inside it.
writeFileSync(`${res}/drawable/ic_splash.xml`, vector('The white crow of the launch screen.', 237, 337, 1.6, WHOLE));

/* ───────────── Pictures ───────────── */

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
async function render(out, art, px, { round = false, ground } = {}) {
  await page.setViewportSize({ width: px, height: px });
  await page.setContent(`<body style="margin:0;background:${ground ?? 'transparent'}"><div style="width:${px}px;height:${px}px;overflow:hidden;${round ? 'border-radius:50%' : ''}">${art.replace('<svg ', `<svg width="${px}" height="${px}" style="display:block" `)}</div></body>`);
  writeFileSync(out, await page.screenshot({ omitBackground: !ground }));
}
for (const px of [192, 512]) {
  await render(`public/icon-${px}.png`, icon, px);
  await render(`public/icon-maskable-${px}.png`, maskable, px);
}
// iOS cuts the corners itself and paints transparency black: the full-bleed square.
await render('public/icon-180.png', square, 180);
for (const [dpi, px] of Object.entries({ mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 })) {
  await render(`${res}/mipmap-${dpi}/ic_launcher.png`, icon, px);
  await render(`${res}/mipmap-${dpi}/ic_launcher_round.png`, maskable, px, { round: true });
}

const ios = 'ios/App/App/Assets.xcassets';
const flat = [];
await render(`${ios}/AppIcon.appiconset/AppIcon-512@2x.png`, square, 1024, { ground: GROUND });
flat.push(`${ios}/AppIcon.appiconset/AppIcon-512@2x.png`);
// The launch picture is cropped to any screen shape: a bird in the middle of plain colour.
const launch = svg(crow(251, 277, 0.42, WHOLE));
for (const f of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) {
  await render(`${ios}/Splash.imageset/${f}`, launch, 2732, { ground: GROUND });
  flat.push(`${ios}/Splash.imageset/${f}`);
}
await browser.close();
// The App Store rejects icons with an alpha channel, and flat colours pack well as a palette.
execFileSync('python', ['-c', 'import sys\nfrom PIL import Image\nfor f in sys.argv[1:]: Image.open(f).convert("RGB").quantize(64).convert("RGB").save(f, optimize=True)', ...flat]);
console.log('ok');
