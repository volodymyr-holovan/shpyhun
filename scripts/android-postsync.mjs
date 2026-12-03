// Run after `cap sync android`: the Android app lays the page out INSIDE the safe area.
// Without viewport-fit=cover, Capacitor's SystemBars pads the WebView below the status bar,
// above the navigation bar and clear of camera cutouts on every WebView version, so no UI can
// end up under the camera island whatever the CSS does. (iOS and the PWA keep cover and use
// env(safe-area-inset-*) through the --safe-* tokens.)
import { readFileSync, writeFileSync } from 'node:fs';

const file = 'android/app/src/main/assets/public/index.html';
const html = readFileSync(file, 'utf8');
const out = html.replace(/(<meta name="viewport" content="[^"]*?),\s*viewport-fit=cover/, '$1');
if (out === html && html.includes('viewport-fit=cover')) throw new Error('viewport meta not found in ' + file);
writeFileSync(file, out);
console.log('android: viewport-fit=cover removed (native safe-area padding)');
