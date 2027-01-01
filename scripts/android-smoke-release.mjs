// Smoke test of the signed release APK (no DevTools there): find on-screen text through
// the accessibility tree and drive it with real taps and keys.
// Usage: node scripts/android-smoke-release.mjs   (release APK installed, emulator running)
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';

const SDK = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT;
const ADB = SDK ? `${SDK}/platform-tools/adb${process.platform === 'win32' ? '.exe' : ''}` : 'adb';
const SHOTS_ROOT = process.env.DEVICE_SHOTS ?? '.device-shots';
const PKG = 'com.volodymyrholovan.shpyhun';
const SHOTS = `${SHOTS_ROOT}/release`;
mkdirSync(SHOTS, { recursive: true });
const adb = (...a) => execFileSync(ADB, a, { encoding: 'utf8', maxBuffer: 64 << 20 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`);
};

function dump() {
  for (let i = 0; i < 3; i++) {
    try {
      adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml');
      return adb('shell', 'cat', '/sdcard/ui.xml');
    } catch {
      /* the dump fails while the screen animates; retry */
    }
  }
  return '';
}

/** Bounds centre of the first node whose text or content-desc contains `t` (case-insensitive). */
function find(t, xml = dump()) {
  const re = /<node [^>]*?(?:text|content-desc)="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/g;
  for (const m of xml.matchAll(re)) {
    if (m[1].toLowerCase().includes(t.toLowerCase())) return { x: (+m[2] + +m[4]) >> 1, y: (+m[3] + +m[5]) >> 1 };
  }
  return null;
}

async function tapText(t) {
  const p = find(t);
  if (!p) return false;
  adb('shell', 'input', 'tap', String(p.x), String(p.y));
  await sleep(900);
  return true;
}

const shot = (n) => writeFileSync(`${SHOTS}/${n}.png`, execFileSync(ADB, ['exec-out', 'screencap', '-p'], { maxBuffer: 64 << 20 }));
const front = () => /topResumedActivity[^\n]*shpyhun/.test(adb('shell', 'dumpsys', 'activity', 'activities'));

adb('shell', 'am', 'force-stop', PKG);
adb('shell', 'pm', 'clear', PKG);
// The app speaks the language of the phone, and the emulator's is English.
adb('shell', 'cmd', 'locale', 'set-app-locales', PKG, '--user', '0', '--locales', 'uk-UA');
adb('logcat', '-c');
execFileSync(ADB, ['shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1'], { stdio: 'ignore' });
let menu = null;
for (let t = 0; t < 20 && !menu; t++) {
  await sleep(500);
  menu = find('Шпигун. Усі');
}
shot('0-menu');
check('release app starts on the game menu', !!menu);
await tapText('Шпигун. Усі');
await sleep(800);
const home = find('Нова гра');
shot('1-home');
check('the Spy poster opens Spy home', !!home);
// (Emulator images are userdebug and open every WebView to DevTools, so check the app flag instead.)
let runAs = '';
try {
  runAs = adb('shell', 'run-as', PKG, 'id');
} catch (e) {
  runAs = String(e.stdout ?? '') + String(e.stderr ?? '');
}
check('release: app is not debuggable', /not debuggable/.test(runAs), runAs.trim().slice(0, 80));

check('tap «Нова гра» opens setup', (await tapText('Нова гра')) && !!find('Роздати ролі'));
shot('2-setup');
adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
await sleep(900);
check('back returns home (App plugin kept by R8)', !!find('Нова гра'));

await tapText('Нова гра');
await tapText('Роздати ролі');
await sleep(500);
const pad = find('Відкрити роль');
check('deal screen with the open button', !!pad);
if (pad) {
  adb('shell', 'input', 'tap', String(pad.x), String(pad.y));
  await sleep(400);
}
const sec = adb('shell', 'dumpsys', 'window', 'windows');
const i = sec.indexOf(`${PKG}/${PKG}.MainActivity`);
check('FLAG_SECURE during the game (local plugin kept by R8)', i >= 0 && /\bSECURE\b/.test(sec.slice(i, i + 4000)));
adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
await sleep(900);
check('back in the game asks first', !!find('Перервати роздачу'));
shot('3-leave');
await tapText('Вийти з гри');
await sleep(600);
check('leaving the game returns home', !!find('Нова гра'));

adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
await sleep(800);
await tapText('Налаштування');
// The copy is below the fold of a phone.
adb('shell', 'input', 'swipe', '540', '1700', '540', '300', '250');
await sleep(900);
await tapText('Зберегти копію');
await sleep(2000);
const x = dump();
check('system save dialog opens (DevicePlugin.saveDocument)', /documentsui/.test(x));
shot('4-save');
adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
await sleep(1200);
check('cancelling the dialog returns to the app', front());

adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
await sleep(800);
check('back from settings returns to the game menu', !!find('Мафія. Місто'));
adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
await sleep(1200);
check('back on the menu sends the app to the background', !front());

const crash = adb('logcat', '-d', '-b', 'crash');
check('no crash in logcat', !crash.includes(PKG), crash.slice(0, 200));
const fail = results.filter((r) => !r).length;
console.log(`\n${results.length - fail}/${results.length} passed`);
process.exit(fail ? 1 : 0);
