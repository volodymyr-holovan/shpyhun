// End-to-end update test on the emulator: an older signed build must find the latest GitHub
// release, download it, ask for the install permission once, and install it.
// Usage: install an older release-signed APK first, then: node scripts/android-update-test.mjs <expected-version>
// With the testers' code as a second word it goes the way of a tester instead: from the settings to the newest
// test version (docs/RELEASING.md, «The test version»).
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';

const SDK = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT;
const ADB = SDK ? `${SDK}/platform-tools/adb${process.platform === 'win32' ? '.exe' : ''}` : 'adb';
const SHOTS_ROOT = process.env.DEVICE_SHOTS ?? '.device-shots';
const PKG = 'com.volodymyrholovan.shpyhun';
const EXPECT = process.argv[2] ?? '';
const CODE = process.argv[3] ?? '';
const SHOTS = `${SHOTS_ROOT}/update`;
mkdirSync(SHOTS, { recursive: true });
const adb = (...a) => execFileSync(ADB, a, { encoding: 'utf8', maxBuffer: 64 << 20 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (n) => writeFileSync(`${SHOTS}/${n}.png`, execFileSync(ADB, ['exec-out', 'screencap', '-p'], { maxBuffer: 64 << 20 }));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`);
};

function dump() {
  for (let i = 0; i < 4; i++) {
    try {
      adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml');
      return adb('shell', 'cat', '/sdcard/ui.xml');
    } catch {
      /* retry while the screen animates */
    }
  }
  return '';
}
function find(re, xml = dump()) {
  const rx = /<node [^>]*?(?:text|content-desc)="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/g;
  for (const m of xml.matchAll(rx)) if (re.test(m[1])) return { text: m[1], x: (+m[2] + +m[4]) >> 1, y: (+m[3] + +m[5]) >> 1 };
  return null;
}
async function waitFor(re, ms = 20000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const f = find(re);
    if (f) return f;
    await sleep(700);
  }
  return null;
}
const tap = async (p) => {
  adb('shell', 'input', 'tap', String(p.x), String(p.y));
  await sleep(1200);
};
const version = () => (adb('shell', 'dumpsys', 'package', PKG).match(/versionName=(\S+)/) ?? [])[1];

const before = version();
console.log('installed:', before);
// A new player gets the language of the phone, and the emulator's is English.
adb('shell', 'cmd', 'locale', 'set-app-locales', PKG, '--user', '0', '--locales', 'uk-UA');
adb('shell', 'am', 'force-stop', PKG);
execFileSync(ADB, ['shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1'], { stdio: 'ignore' });

if (CODE) {
  await tap(await waitFor(/^Налаштування$/));
  let row = null;
  const low = Number(/(\d+)x(\d+)/.exec(adb('shell', 'wm', 'size'))[2]) * 0.9;
  // The tree lists what is still below the screen too, at 0,0.
  for (let i = 0; i < 14 && !((row = find(/^Код тестувальника$/)) && row.y > 0 && row.y < low); i++) {
    adb('shell', 'input', 'swipe', '500', '1500', '500', '900', '400');
    await sleep(700);
  }
  check('the settings ask for the testers’ code', !!row);
  await tap(row);
  adb('shell', 'input', 'text', CODE);
  await sleep(800);
  shot('1-code');
  const go = await waitFor(/^Перейти на тестову версію$/, 5000);
  await tap(go);
} else {
  const notice = await waitFor(/Вийшла версія/);
  shot('1-notice');
  check('home shows the new release', !!notice, notice?.text);
  const btn = await waitFor(/^Оновити$/i, 5000);
  if (btn) await tap(btn);
}

// Download, then Android's "install unknown apps" page (first time only).
const perm = await waitFor(/Allow from this source|Дозволити з цього джерела/i, 60000);
shot('2-permission');
check('asks for the install permission once', !!perm);
if (perm) {
  const sw = find(/Allow from this source|Дозволити з цього джерела/i);
  await tap(sw);
  adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
  await sleep(1500);
}

// Back in the app: it continues by itself into the system installer.
const install = await waitFor(/^(Update|Install|Оновити|Установити|Встановити)$/i, 20000);
shot('3-installer');
const inInstaller = /packageinstaller/.test(dump());
check('system installer opens with the update', !!install && inInstaller);
if (install && inInstaller) await tap(install);

let after = before;
for (let i = 0; i < 40 && after === before; i++) {
  await sleep(1000);
  after = version();
}
shot('4-done');
check(`app updated ${before} → ${EXPECT}`, after === EXPECT, after);

// The new version starts clean: no notice, no leftover APK.
adb('shell', 'am', 'force-stop', PKG);
execFileSync(ADB, ['shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1'], { stdio: 'ignore' });
await waitFor(/Шпигун. Усі/, 15000);
await sleep(2500);
check('no update notice after updating', !find(/Вийшла версія/));
shot('5-after');

const crash = adb('logcat', '-d', '-b', 'crash');
check('no crash', !crash.includes(PKG), crash.slice(0, 200));
const fail = results.filter((r) => !r).length;
console.log(`\n${results.length - fail}/${results.length} passed`);
process.exit(fail ? 1 : 0);
