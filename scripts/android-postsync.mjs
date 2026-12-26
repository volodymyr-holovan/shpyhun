// Run after `cap sync android`. First: the Android app lays the page out INSIDE the safe area.
// Without viewport-fit=cover, Capacitor's SystemBars pads the WebView below the status bar,
// above the navigation bar and clear of camera cutouts on every WebView version, so no UI can
// end up under the camera island whatever the CSS does. (iOS and the PWA keep cover and use
// env(safe-area-inset-*) through the --safe-* tokens.)
// Then: files that only a browser asks for stay out of the APK.
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';

const root = 'android/app/src/main/assets/public';
const file = `${root}/index.html`;
const html = readFileSync(file, 'utf8');
const out = html.replace(/(<meta name="viewport" content="[^"]*?),\s*viewport-fit=cover/, '$1');
if (out === html && html.includes('viewport-fit=cover')) throw new Error('viewport meta not found in ' + file);
writeFileSync(file, out.replace(/\s*<link rel="(?:icon|apple-touch-icon|manifest)"[^>]*>/g, '').replace(/\s*<meta (?:property="og|name="twitter)[^>]*>/g, ''));
const webOnly = readdirSync(root).filter((f) => /^(?:preview\.jpg|sw\.js|version\.json|manifest\.webmanifest|icon.*\.(?:png|svg))$/.test(f));
for (const f of webOnly) rmSync(`${root}/${f}`);
console.log(`android: viewport-fit=cover removed (native safe-area padding), ${webOnly.length} web-only files left out`);
