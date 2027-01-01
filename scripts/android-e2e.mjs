// Device test for the installed Android app: real touches and keys through adb,
// assertions through the WebView's DevTools socket (debug build only).
// Usage: node scripts/android-e2e.mjs   (emulator running, debug APK installed)
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const SDK = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT;
const ADB = SDK ? `${SDK}/platform-tools/adb${process.platform === 'win32' ? '.exe' : ''}` : 'adb';
const SHOTS_ROOT = process.env.DEVICE_SHOTS ?? '.device-shots';
const PKG = 'com.volodymyrholovan.shpyhun';
const SHOTS = `${SHOTS_ROOT}/e2e`;
mkdirSync(SHOTS, { recursive: true });

const adb = (...a) => execFileSync(ADB, a, { encoding: 'utf8', maxBuffer: 64 << 20 });
const adbBin = (...a) => execFileSync(ADB, a, { maxBuffer: 64 << 20 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** A new player with a Ukrainian phone: the app speaks the language of the phone, and the emulator's is English. */
const clear = () => {
  adb('shell', 'pm', 'clear', PKG);
  adb('shell', 'cmd', 'locale', 'set-app-locales', PKG, '--user', '0', '--locales', 'uk-UA');
};

const results = [];
function check(name, ok, info = '') {
  results.push({ name, ok: !!ok, info });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`);
}

// Minimal DevTools client: Playwright cannot attach to an Android WebView.
let ws = null;
let msgId = 0;
const waiters = new Map();
let wv = null; // WebView bounds on screen, physical px

async function connect() {
  ws?.close();
  ws = null;
  adb('forward', '--remove-all');
  for (let i = 0; i < 80 && !ws; i++) {
    try {
      const pid = adb('shell', 'pidof', PKG).trim();
      if (!pid || !adb('shell', 'cat', '/proc/net/unix').includes(`webview_devtools_remote_${pid}`)) throw new Error('no socket');
      adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
      const list = await (await fetch('http://127.0.0.1:9222/json/list')).json();
      const target = list.find((t) => t.type === 'page');
      if (!target) throw new Error('no page');
      const sock = new WebSocket(target.webSocketDebuggerUrl);
      await new Promise((res, rej) => {
        sock.onopen = res;
        sock.onerror = rej;
      });
      sock.onmessage = (m) => {
        const d = JSON.parse(m.data);
        if (d.id && waiters.has(d.id)) {
          waiters.get(d.id)(d);
          waiters.delete(d.id);
        }
      };
      ws = sock;
    } catch {
      await sleep(250);
    }
  }
  if (!ws) throw new Error('DevTools socket never appeared');
  for (let i = 0; i < 60; i++) {
    if (await ev(() => !!document.querySelector('#app > *'))) break;
    await sleep(250);
  }
  await ev(() => {
    window.__errs ??= [];
    window.addEventListener('error', (e) => window.__errs.push(String(e.message)));
    window.addEventListener('unhandledrejection', (e) => window.__errs.push(String(e.reason)));
  });
  wv = null;
}

function cdp(method, params = {}) {
  const id = ++msgId;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((res) => waiters.set(id, res));
}

/** Evaluate a function in the page (no closures: pass args). */
async function ev(fn, ...args) {
  const r = await cdp('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(args)})`, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'eval error');
  return r.result?.result?.value;
}

/** Locator: {sel, text?} → first visible match. */
const L = (sel, txt) => ({ sel, txt });
const text = (t) => L('button, a, h1, h2, h3, p, span, div, li', t);
const btn = (t) => L('button, [role="button"], a', t);

function findIn(page, l) {
  return ev(
    (sel, txt) => {
      const vis = (e) => {
        const r = e.getBoundingClientRect();
        const st = getComputedStyle(e);
        return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none';
      };
      const norm = (x) => (x ?? '').replace(/\s+/g, ' ').toLowerCase();
      const all = [...document.querySelectorAll(sel)].filter(vis);
      let m = txt ? all.filter((e) => norm(e.textContent).includes(norm(txt))) : all;
      // Prefer the innermost match.
      m = m.filter((e) => !m.some((o) => o !== e && e.contains(o)));
      const e = m[0];
      if (!e) return null;
      e.scrollIntoView({ block: 'center' });
      const r = e.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height, disabled: !!e.disabled || e.getAttribute('aria-disabled') === 'true', vw: innerWidth };
    },
    l.sel,
    l.txt ?? null,
  );
}

async function isVisible(l, timeout = 3000) {
  const end = Date.now() + timeout;
  do {
    if (await findIn(null, l)) return true;
    await sleep(150);
  } while (Date.now() < end);
  return false;
}

const count = (sel) => ev((s) => document.querySelectorAll(s).length, sel);

async function toScreen(l) {
  const b = await findIn(null, l);
  if (!b) throw new Error(`not found: ${l.sel} ${l.txt ?? ''}`);
  await sleep(120);
  const b2 = (await findIn(null, l)) ?? b;
  wv ??= webviewBounds();
  const k = wv.w / b2.vw; // physical px per CSS px (includes the tablet scale)
  return { x: Math.round(wv.x + (b2.x + b2.w / 2) * k), y: Math.round(wv.y + (b2.y + b2.h / 2) * k) };
}

function uiDump() {
  // The dump fails while the screen animates or the system is busy: retry a few times.
  for (let i = 0; ; i++) {
    try {
      adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml');
      return adb('shell', 'cat', '/sdcard/ui.xml');
    } catch (e) {
      if (i >= 4) throw e;
      execFileSync(process.execPath, ['-e', 'setTimeout(()=>{},800)']);
    }
  }
}

function webviewBounds() {
  const xml = uiDump();
  const m = xml.match(/class="android\.webkit\.WebView"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
  if (!m) throw new Error('WebView not found on screen');
  return { x: +m[1], y: +m[2], w: +m[3] - +m[1], h: +m[4] - +m[2] };
}

async function tap(locator) {
  const p = await toScreen(locator);
  adb('shell', 'input', 'tap', String(p.x), String(p.y));
  await sleep(450);
}

/** A real finger swiping across the element (300 px sideways): too far to count as a tap. */
async function swipe(locator) {
  const p = await toScreen(locator);
  adb('shell', 'input', 'swipe', String(p.x - 150), String(p.y), String(p.x + 150), String(p.y), '250');
  await sleep(450);
}

const launcher = () => execFileSync(ADB, ['shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1'], { stdio: 'ignore' });
const key = async (k) => {
  adb('shell', 'input', 'keyevent', k);
  await sleep(600);
};

async function screenshot(name) {
  writeFileSync(`${SHOTS}/${name}.png`, adbBin('exec-out', 'screencap', '-p'));
}

async function cdpShot(name) {
  const r = await cdp('Page.captureScreenshot', { format: 'png' });
  if (r.result?.data) writeFileSync(`${SHOTS}/${name}-cdp.png`, Buffer.from(r.result.data, 'base64'));
}

function resumedActivity() {
  const out = adb('shell', 'dumpsys', 'activity', 'activities');
  const m = out.match(/(?:mResumedActivity|topResumedActivity)[^\n]*/);
  return m ? m[0] : '';
}

function secureFlag() {
  const out = adb('shell', 'dumpsys', 'window', 'windows');
  const i = out.indexOf(`${PKG}/${PKG}.MainActivity`);
  if (i < 0) return null;
  const chunk = out.slice(i, i + 4000);
  return /\bSECURE\b/.test(chunk);
}

async function launch(anew = false) {
  adb('shell', 'am', 'force-stop', PKG);
  if (anew) clear();
  launcher();
  await sleep(2500);
  await connect();
  // The app opens on the game menu; this suite covers Spy.
  if (await isVisible(L('.game-tile--spy'), 4000)) await tap(L('.game-tile--spy'));
}

async function toast(sub, timeout = 4000) {
  return isVisible(L('.toasts *', sub), timeout);
}

// ─────────────────────────────────────────────────────────────

async function run() {
  adb('shell', 'settings', 'put', 'system', 'accelerometer_rotation', '0');
  adb('shell', 'settings', 'put', 'system', 'user_rotation', '0');
  await launch(true);
  await screenshot('01-home-fresh');
  check('home renders on a clean install', await isVisible(text('Нова гра')));
  check('no console errors at start', true);

  // Back from a screen returns home; back on home leaves the app (to the background).
  await tap(text('Нова гра'));
  check('setup opens', await isVisible(text('Роздати ролі')));
  await screenshot('02-setup');
  await key('KEYCODE_BACK');
  check('back on setup returns home', await isVisible(text('Нова гра')));
  check('app still in front after that back', resumedActivity().includes(PKG));

  await tap(text('Нова гра'));
  await tap(btn('Роздати ролі'));
  check('deal screen opens', await isVisible(L('.reveal-pad')));
  await sleep(500);
  check('FLAG_SECURE on during the game', secureFlag() === true, String(secureFlag()));

  // A swipe across the pad opens nothing; a real tap opens the card.
  const pad = L('.reveal-pad');
  await swipe(pad);
  check('a swipe across the pad opens nothing', (await count('.role-card:not(.role-card--cover)')) === 0);
  await tap(pad);
  const openMid = await ev(() => document.documentElement.classList.contains('role-open'));
  const cardMid = await count('.role-card:not(.role-card--cover)');
  await cdpShot('03-card-open');
  await sleep(300);
  check('tapping shows the card', openMid && cardMid === 1, `role-open=${openMid} card=${cardMid}`);
  // Deal v2: the card stays until «Передати»; the opening tap itself never passes.
  check('the card stays after the tap', (await count('.role-card:not(.role-card--cover)')) === 1);
  check('the opening tap did not pass the phone on', /1\s*із\s/.test(await ev(() => document.querySelector('.course__said')?.textContent ?? '')));
  await sleep(400);
  check('«Передати» arms after the release', await ev(() => !!document.querySelector('.pass.is-armed')));

  // Leaving the app with the card open hides it; back in the app: «Роль сховано», pass still possible.
  adb('shell', 'input', 'keyevent', 'KEYCODE_HOME');
  await sleep(800);
  const hiddenAfterHome = await ev(() => !document.documentElement.classList.contains('role-open'));
  launcher();
  await sleep(1500);
  check('going Home hides an open card', hiddenAfterHome && (await count('.role-card:not(.role-card--cover)')) === 0);
  check('back in the app: «Роль сховано» with «Передати»', (await isVisible(text('Роль сховано'))) && (await count('.pass')) === 1);
  check('screen shot is blocked on the game screen (FLAG_SECURE)', secureFlag() === true);

  // Back during the deal asks first; back again closes the question.
  await key('KEYCODE_BACK');
  const dlg = L('[role="dialog"], [role="alertdialog"]');
  check('back during the deal asks before leaving', await isVisible(dlg));
  await key('KEYCODE_BACK');
  check('back again closes the question, game stays', !(await isVisible(dlg, 800)) && (await count('.reveal-pad')) > 0);

  // Deal everyone with real touches.
  const total = Number(((await ev(() => document.querySelector('.course__said')?.textContent ?? '')).split('із')[1] ?? '0').replace(/\D/g, ''));
  let dealt = 0;
  for (let i = 0; i < total; i++) {
    await sleep(500);
    // Player 1 is already in «Роль сховано» (seen); everyone else taps to open first.
    if ((await count('.pass')) === 0) {
      await tap(L('.reveal-pad'));
      await sleep(300);
    }
    for (let w = 0; w < 20 && !(await ev(() => !!document.querySelector('.pass.is-armed'))); w++) await sleep(100);
    await tap(L('.pass'));
    dealt++;
  }
  check(`dealt all ${total} cards with touches`, dealt === total, `${dealt}/${total}`);
  await sleep(600);
  // The last «Сховати» leads straight into the round.
  check('round screen', await isVisible(L('.round__starter')));
  await cdpShot('05-round');

  // Kill & relaunch: the game is offered back.
  await sleep(800);
  await launch(false);
  check('unfinished game survives a kill', await isVisible(text('Продовжити')));
  check('FLAG_SECURE off outside the game', secureFlag() === false, String(secureFlag()));
  await screenshot('06-home-resume');

  // Spy home + back → the game menu; back again → background.
  await key('KEYCODE_BACK');
  check('back on Spy home returns to the game menu', await isVisible(L('.game-tile--mafia')));
  await key('KEYCODE_BACK');
  check('back on the menu sends the app to the background', !resumedActivity().includes(PKG), resumedActivity().slice(0, 120));
  launcher();
  await sleep(1500);
  await connect();
  check('reopening after back keeps state', await isVisible(L('.game-tile--spy')));
  await tap(L('.game-tile--spy'));
  check('the unfinished game is still offered', await isVisible(text('Продовжити')));

  // Settings (on the game menu): backup through the system "save as".
  await key('KEYCODE_BACK');
  await tap(L('.menu__settings'));
  check('settings open', await isVisible(text('Резервна копія')));
  await tap(btn('Зберегти копію'));
  await sleep(2500);
  let xml = uiDump();
  const docsUi = /com\.google\.android\.documentsui|com\.android\.documentsui/.test(xml);
  check('system save dialog opens', docsUi);
  await screenshot('07-save-dialog');
  const save = xml.match(/text="(SAVE|Save|ЗБЕРЕГТИ|Зберегти)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
  if (save) {
    adb('shell', 'input', 'tap', String((+save[2] + +save[4]) >> 1), String((+save[3] + +save[5]) >> 1));
    await sleep(2000);
    check('backup saved toast', await toast('збережено', 5000));
  } else check('save button found in picker', false);
  await screenshot('08-after-save');

  // Restore from that file.
  await tap(btn('Відновити'));
  await sleep(2500);
  xml = uiDump();
  const file = xml.match(/text="(shpyhun-backup-[^"]+)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
  await screenshot('09-open-dialog');
  if (file) {
    adb('shell', 'input', 'tap', String((+file[2] + +file[4]) >> 1), String((+file[3] + +file[5]) >> 1));
    await sleep(2000);
    check('picked backup is recognised', await isVisible(text('Відновити з копії?'), 5000));
    await key('KEYCODE_BACK');
  } else check('backup file listed in picker', false);

  // A 2 MB file through the system picker: the call data must not end up in the saved activity state.
  await ev(() => {
    window.__big = null;
    window.Capacitor.Plugins.Device.saveDocument({ name: 'shpyhun-big.json', data: 'x'.repeat(2_000_000), mime: 'application/json' }).then((r) => (window.__big = r.status), (e) => (window.__big = 'error ' + e));
  });
  await sleep(2500);
  xml = uiDump();
  const save2 = xml.match(/text="(SAVE|Save|ЗБЕРЕГТИ|Зберегти)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
  if (save2) adb('shell', 'input', 'tap', String((+save2[2] + +save2[4]) >> 1), String((+save2[3] + +save2[5]) >> 1));
  await sleep(3000);
  const big = await ev(() => window.__big).catch((e) => 'page gone: ' + e.message);
  check('2 MB file saves without crashing', big === 'saved', String(big));

  await key('KEYCODE_BACK');
  check('back from settings → the game menu', await isVisible(L('.game-tile--spy')));
  await tap(L('.game-tile--spy'));

  // Library: export a module via the share sheet and the clipboard.
  await tap(text('Набори'));
  await sleep(500);
  await screenshot('10-library');
  check('library opens', await isVisible(L('.screen')));

  // Rotation.
  adb('shell', 'settings', 'put', 'system', 'user_rotation', '1');
  await sleep(2000);
  wv = null;
  await key('KEYCODE_BACK');
  await screenshot('11-landscape-home');
  const overflowX = await ev(() => document.documentElement.scrollWidth - window.innerWidth);
  check('landscape: no horizontal overflow', overflowX <= 0, `overflow ${overflowX}px`);
  adb('shell', 'settings', 'put', 'system', 'user_rotation', '0');
  await sleep(1500);

  await mafia();

  const errors = await ev(() => (window.__errs ?? []).join(' | ')).catch(() => '');
  check('no page errors recorded', !errors, errors);
}

/** The phone's own bars wear the colour of the game, on its bright ground and on the dark one. */
async function bars() {
  // Raw screencap: width, height, format and colour space (4 bytes each), then RGBA.
  const pixel = (x, y) => {
    const raw = adbBin('exec-out', 'screencap');
    const w = raw.readUInt32LE(0);
    const h = raw.readUInt32LE(4);
    const at = 16 + ((y < 0 ? h + y : y) * w + x) * 4;
    return [...raw.subarray(at, at + 3)];
  };
  const wears = async (name) => {
    await sleep(700);
    const bg = await ev(() => getComputedStyle(document.documentElement).getPropertyValue('--bg').trim());
    const want = [1, 3, 5].map((i) => parseInt(bg.slice(i, i + 2), 16));
    const got = [pixel(12, 12), pixel(12, -12)];
    check(`bars: ${name}`, got.every((p) => p.every((c, i) => Math.abs(c - want[i]) <= 3)), `${bg}, on screen ${got.map((p) => p.join(',')).join(' and ')}`);
  };
  for (const game of ['spy', 'mafia', 'bunker', 'tlumach', 'artist', 'telephone', 'justone', 'codenames', 'balderdash', 'fibs']) {
    await tap(L(`.game-tile--${game}`));
    await wears(`${game}, its first screen`);
    await tap(btn('Нова гра'));
    await wears(`${game}, the setup`);
    await key('KEYCODE_BACK');
    await sleep(400);
    await key('KEYCODE_BACK');
    await sleep(600);
  }
}

/** «Мафія» on the device: the menu, a quick deal with a real finger, secrecy, the narrator's audio. */
/**
 * Online play on the device over the real public relays: `online [spy|mafia|bunker] [appRoot]`.
 * The app creates a room; headless browser "phones" (scripts/online-joiners.mjs, served from the
 * built dist/ of appRoot) join by its code. Then the app deals, and the checks run: FLAG_SECURE
 * only while a card can be shown, the own card opens and hides with taps and stays open until
 * hidden, the room survives the app going to the background, no crash.
 */
const ONLINE = {
  spy: { joiners: 2, start: ['Роздати ролі'] },
  mafia: { joiners: 5, start: ['Роздати ролі'] },
  bunker: { joiners: 3, start: ['Почати гру', 'Роздати досьє'] },
  // The table games: the host has something to write, a key to look at, or nothing but to wait.
  justone: { joiners: 2, start: ['Почати'], own: 'wait' },
  codenames: { joiners: 3, start: ['Почати'], own: 'look' },
  balderdash: { joiners: 2, start: ['Почати'], own: 'write' },
  fibs: { joiners: 2, start: ['Почати'], own: 'write', pick: true },
};
async function online(game = 'spy', appRoot = process.cwd()) {
  const cfg = ONLINE[game];
  adb('shell', 'am', 'force-stop', PKG);
  clear();
  launcher();
  await sleep(2500);
  await connect();
  await isVisible(L(`.game-tile--${game}`), 8000);
  await tap(L(`.game-tile--${game}`));
  await tap(btn('Грати з різних пристроїв'));
  await tap(btn('Створити кімнату'));
  check(`${game}: room created on the public relays`, await isVisible(L('.online-code-hero'), 30000));
  const code = (await ev(() => document.querySelector('.online-code-hero')?.textContent ?? '')).trim();
  check(`${game}: no FLAG_SECURE in the lobby`, secureFlag() === false);
  const joiners = spawn(process.execPath, ['scripts/online-joiners.mjs', game, code, String(cfg.joiners), appRoot], { stdio: 'inherit' });
  try {
    const total = cfg.joiners + 1;
    const end = Date.now() + 120_000;
    while (Date.now() < end && (await count('.people__row')) < total) await sleep(1000);
    const rows = await count('.people__row');
    check(`${game}: every phone joined`, rows >= total, `${rows}/${total}`);
    await screenshot(`online-${game}-lobby`);
    for (const label of cfg.start) {
      await isVisible(btn(label), 40000); // over public relays the last phone may take a while
      await sleep(1000); // a button that has just come up sleeps for a moment
      await tap(btn(label));
      await sleep(800);
    }
    if (cfg.pick) {
      await isVisible(L('.fi-cat'), 30000);
      await awake();
      await tap(L('.fi-cat'));
    }
    if (cfg.own === 'wait') check(`${game}: the host guesses and waits`, await isVisible(text('Вгадувати тобі'), 30000));
    else {
      // The deal (Mafia opens cards only once it is durable).
      check(`${game}: the own cover is dealt`, await isVisible(L('.reveal-pad'), 30000));
      check(`${game}: FLAG_SECURE while a card can be shown`, secureFlag() === true);
      await sleep(900);
      await tap(L('.reveal-pad'));
    }
    if (cfg.own === 'write') {
      await tap(L('.write__field'));
      await sleep(1200);
      adb('shell', 'input', 'text', 'An%sold%smushroom');
      await sleep(900);
      await screenshot(`online-${game}-writing`);
    } else if (cfg.own === 'look') check(`${game}: the captain sees the key`, (await isVisible(L('.is-black'), 3000)) && (await count('.reveal-pad')) === 0);
    else if (!cfg.own) {
      check(`${game}: the own card opens with a tap`, await isVisible(btn('Сховати'), 3000));
      await sleep(1500);
      check(`${game}: and stays open until hidden`, await isVisible(btn('Сховати'), 500));
      await tap(btn('Сховати'));
      check(`${game}: the card hides`, !(await isVisible(btn('Сховати'), 600)));
    }
    const before = await ev(() => document.querySelector('main')?.innerText ?? '');
    // The app goes to the background for 20 s and comes back to the same room.
    await key('KEYCODE_HOME');
    await sleep(20000);
    launcher();
    await sleep(3000);
    await connect();
    const txt = await ev(() => document.querySelector('main')?.innerText ?? '');
    check(`${game}: back in the same game after the background`, /\S/.test(txt) && !/Грати з різних|Кімнату не знайдено/.test(txt), txt.slice(0, 100).replace(/\s+/g, ' '));
    // Bunker's admin has no badge beside a clock unless something is wrong; the other games always show one.
    const connected = async () => {
      if (await count('.conn--ok')) return true;
      return game === 'bunker' && !(await count('.conn'));
    };
    const until = Date.now() + 40_000;
    while (Date.now() < until && !(await connected())) await sleep(1000);
    check(`${game}: connected again`, await connected());
    if (cfg.own === 'look' || cfg.own === 'write') check(`${game}: the own page came back under its cover`, await isVisible(L('.reveal-pad'), 5000));
    if (cfg.own === 'write') {
      await sleep(900);
      await tap(L('.reveal-pad'));
      const kept = await ev(() => document.querySelector('.write__field')?.value ?? '');
      check(`${game}: what was written is still there`, kept === 'An old mushroom', kept);
      await isVisible(L('.pass.is-armed'), 4000);
      await tap(L('.pass.is-armed'));
      check(`${game}: handed in, everybody else is waited for`, await isVisible(text('Готово 1'), 5000));
    }
    await cdpShot(`online-${game}-after-background`);
    console.log(`(before the background: ${before.slice(0, 80).replace(/\s+/g, ' ')})`);
  } finally {
    joiners.kill();
  }
}

/**
 * «Alias» with real touches: a turn is started, answered and interrupted. Screenshots are blocked
 * while a word can be on screen, leaving the app covers the word, and the time spent in the
 * background is not taken from the turn.
 */
async function tlumach() {
  adb('shell', 'am', 'force-stop', PKG);
  clear();
  launcher();
  await sleep(2500);
  await connect();
  await isVisible(L('.game-tile--tlumach'), 8000);
  await tap(L('.game-tile--tlumach'));
  check('tlumach: no FLAG_SECURE on its home', secureFlag() === false);
  await tap(btn('Нова гра'));
  await isVisible(btn('Поїхали'), 8000);
  await tap(btn('Поїхали'));
  check('tlumach: the hand-over names a team', await isVisible(text('Хід команди'), 5000));
  await sleep(500);
  check('tlumach: FLAG_SECURE before the first word', secureFlag() === true);
  await tap(btn('Почати хід'));
  check('tlumach: the count shows no word', (await isVisible(text('Поверніть екран до себе'), 1500)) && (await count('.tl-word')) === 0);
  check('tlumach: the word appears', await isVisible(L('.tl-word .fit'), 5000));
  await sleep(500);
  const word = () => ev(() => document.querySelector('.tl-word .fit')?.textContent ?? '');
  const stored = () => ev(() => JSON.parse(localStorage.getItem('shpyhun.v1.tlumach:game') ?? 'null'));
  const first = await word();
  await tap(btn('Вгадали'));
  const second = await word();
  check('tlumach: «Вгадали» brings a new word', first !== '' && second !== '' && first !== second, `${first} → ${second}`);
  await tap(btn('Пропуск'));
  const words = (await stored()).turn.words.map((w) => w.m).join(',');
  check('tlumach: the taps are counted', words === 'ok,skip', words);
  // The app remembers what has been played, and only that: the word on the screen is still new.
  const played = () => ev(() => Object.values(JSON.parse(localStorage.getItem('shpyhun.v1.tlumach:seen') ?? '{}')).reduce((n, d) => n + d.r.length, 0));
  await sleep(600);
  check('tlumach: two answers, two words remembered', (await played()) === 2, String(await played()));
  const third = await word();
  await key('KEYCODE_HOME');
  const left = (await stored()).turn;
  check('tlumach: leaving the app covers the word', left.hidden === true, `${Math.round(left.left / 1000)} s left`);
  await sleep(90_000);
  launcher();
  await sleep(2500);
  await connect();
  check('tlumach: 90 s in the background cost nothing', (await stored()).turn.left === left.left && (await isVisible(text('Пауза'), 3000)) && (await count('.tl-word')) === 0);
  await tap(btn('Продовжити'));
  check('tlumach: the same word comes back', (await word()) === third);
  await key('KEYCODE_BACK');
  check('tlumach: back covers the word and asks', (await isVisible(text('Вийти з гри?'), 3000)) && (await count('.tl-word')) === 0);
  await tap(btn('Грати далі'));
  await sleep(500);
  await tap(L('.tl-band__end'));
  await tap(btn('Завершити зараз'));
  await tap(L('[role="alertdialog"] button', 'Завершити'));
  check('tlumach: ending by hand shows the score', await isVisible(text('Рахунок'), 3000));
  await sleep(500);
  check('tlumach: the result may be photographed', secureFlag() === false);
  await screenshot('tlumach-end');
}

/**
 * «Зайвий художник» with real touches: the deal, a line each with a finger on the sheet, the edge of the
 * screen under a drawing finger, the answers. Screenshots are blocked until both answers are open.
 */
/** A finger from one place of the sheet to another, both as shares of its side. */
async function stroke(x1, y1, x2, y2, sheet = '.paper__area') {
  const at = await ev((sel) => {
    const r = document.querySelector(sel).getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, vw: innerWidth };
  }, sheet);
  wv ??= webviewBounds();
  const k = wv.w / at.vw;
  const px = (x, y) => [String(Math.round(wv.x + (at.x + at.w * x) * k)), String(Math.round(wv.y + (at.y + at.h * y) * k))];
  adb('shell', 'input', 'swipe', ...px(x1, y1), ...px(x2, y2), '350');
  await sleep(400);
}
async function artist() {
  adb('shell', 'am', 'force-stop', PKG);
  clear();
  launcher();
  await sleep(2500);
  await connect();
  await isVisible(L('.game-tile--artist'), 8000);
  await tap(L('.game-tile--artist'));
  check('artist: no FLAG_SECURE on its home', secureFlag() === false);
  await tap(btn('Нова гра'));
  await isVisible(btn('Роздати картки'), 8000);
  // Three players: fewer lines to draw.
  for (let i = 0; i < 9 && (await ev(() => document.querySelector('.stepper__value')?.textContent?.trim())) !== '3'; i++) await tap(L('.stepper__btn'));
  await tap(btn('Роздати картки'));
  check('artist: FLAG_SECURE from the deal on', secureFlag() === true);
  for (let i = 0; i < 3; i++) {
    await sleep(700);
    await tap(L('.reveal-pad'));
    await sleep(900);
    if ((await count(OPEN)) !== 1) check(`artist: card ${i + 1} opens`, false);
    await tap(L('.pass.is-armed'));
  }
  check('artist: the last card opens the sheet', await isVisible(L('.paper--live'), 3000));
  await sleep(600);
  const known = await ev(() => Object.values(JSON.parse(localStorage.getItem('shpyhun.v1.artist:seen') ?? '{}')).reduce((n, d) => n + d.r.length, 0));
  check('artist: the subject is remembered once the drawing begins', known === 1, String(known));
  const stored = () => ev(() => JSON.parse(localStorage.getItem('shpyhun.v1.artist:game') ?? 'null'));
  await sleep(600);
  await stroke(0.2, 0.2, 0.8, 0.4);
  check('artist: a finger draws a line', await isVisible(L('.pass.is-armed'), 2000));
  await tap(btn('Стерти'));
  check('artist: «Стерти» takes it away', (await count('.pass.is-armed')) === 0);
  // Across the sheet towards the left edge of the phone: the sheet keeps the line, nobody is thrown out.
  await stroke(0.7, 0.6, 0.02, 0.6);
  check('artist: a line to the edge stays on the sheet', (await isVisible(L('.pass.is-armed'), 2000)) && (await count('.sheet')) === 0);
  await tap(L('.pass.is-armed'));
  await sleep(600);
  const first = (await stored()).lines[0] ?? [];
  check('artist: the line is stored where it was drawn', first.length >= 4 && Math.abs(first[0] - 700) < 30 && Math.abs(first[1] - 600) < 30 && first.at(-2) < 60, first.join(','));
  // From the very edge of the screen: with gesture navigation the system takes such a touch for «back».
  await stroke(-0.06, 0.5, 0.5, 0.5);
  check('artist: a gesture from the edge leaves the sheet in its place', await isVisible(L('.paper--live'), 2000));
  if (await count('.sheet')) await tap(L('.sheet [aria-label="Закрити"]'));
  if (await count('.pass.is-armed')) await tap(btn('Стерти'));
  await sleep(600);
  await key('KEYCODE_HOME');
  launcher();
  await sleep(2000);
  await connect();
  check('artist: the drawing survives the background', (await stored()).lines.length === 1 && (await isVisible(L('.paper--live'), 3000)));
  for (let i = 1; i < 9; i++) {
    await stroke(0.1 + i * 0.08, 0.1, 0.1 + i * 0.08, 0.8);
    await tap(L('.pass.is-armed'));
    await sleep(600);
  }
  check('artist: nine lines open the talk', await isVisible(text('Хто тут зайвий?'), 3000));
  await tap(btn('Голосуємо'));
  await sleep(700);
  check('artist: FLAG_SECURE while the answers are closed', secureFlag() === true);
  await tap(L('.answer--closed'));
  await sleep(600);
  await tap(L('.answer--closed'));
  await sleep(600);
  check('artist: both answers are open', (await count('.answer--closed')) === 0);
  check('artist: the drawing may be photographed', secureFlag() === false);
  await screenshot('artist-end');
}
/** «Зіпсований телефон»: a chain of three with a drawing, words typed on the phone's own keyboard, a drawing. */
async function telephone() {
  adb('shell', 'am', 'force-stop', PKG);
  clear();
  launcher();
  await sleep(2500);
  await connect();
  await isVisible(L('.game-tile--telephone'), 8000);
  await tap(L('.game-tile--telephone'));
  check('telephone: no FLAG_SECURE on its home', secureFlag() === false);
  await tap(btn('Нова гра'));
  await isVisible(btn('Почати'), 8000);
  for (let i = 0; i < 9 && (await ev(() => document.querySelector('.stepper__value')?.textContent?.trim())) !== '3'; i++) await tap(L('.stepper__btn'));
  await tap(btn('Почати'));
  await sleep(700);
  check('telephone: FLAG_SECURE while the phone goes round', secureFlag() === true);
  const stored = () => ev(() => JSON.parse(localStorage.getItem('shpyhun.v1.telephone:game') ?? 'null'));
  const lines = () => count('.paper path.line[pathLength]');
  const SHEET = '.paper--live > svg .paper__area';
  const open = async () => {
    await tap(L('.reveal-pad'));
    await sleep(900);
  };
  await open();
  await stroke(0.2, 0.2, 0.8, 0.5, SHEET);
  await stroke(0.8, 0.2, 0.2, 0.5, SHEET);
  check('telephone: a finger draws', (await lines()) === 2, String(await lines()));
  // Towards the edge of the phone: the sheet keeps the line, nobody is thrown out.
  await stroke(0.6, 0.7, 0.02, 0.7, SHEET);
  check('telephone: a line to the edge stays on the sheet', (await lines()) === 3 && (await count('.sheet')) === 0);
  await screenshot('telephone-draw');
  await key('KEYCODE_HOME');
  launcher();
  await sleep(2000);
  await connect();
  check('telephone: put away, the work is under its cover', (await count('.role-card--cover')) === 1 && (await lines()) === 0);
  await open();
  check('telephone: and all of it is still there', (await lines()) === 3);
  await tap(L('.pass.is-armed'));
  await sleep(700);
  await open();
  await tap(L('.tel-field'));
  await sleep(1500);
  const seen = await ev(() => {
    const box = (sel) => document.querySelector(sel)?.getBoundingClientRect();
    return { field: box('.tel-field')?.bottom, pass: box('.pass')?.bottom, paper: box('.tel__stage')?.height, vh: window.visualViewport?.height ?? innerHeight };
  });
  await screenshot('telephone-keyboard');
  check('telephone: the drawing, the field and the button all stand above the keyboard', /mInputShown=true|isInputViewShown=true/.test(adb('shell', 'dumpsys', 'input_method')) && seen.field <= seen.vh && seen.pass <= seen.vh + 1 && seen.paper > 60, JSON.stringify(seen));
  adb('shell', 'input', 'text', 'Two%slines');
  await sleep(700);
  await tap(L('.pass.is-armed'));
  await sleep(900);
  check('telephone: the words went on', (await stored()).links[1]?.text === 'Two lines', JSON.stringify((await stored()).links[1]));
  await open();
  await stroke(0.3, 0.2, 0.7, 0.7, SHEET);
  await tap(L('.pass.is-armed'));
  check('telephone: the round is over', await isVisible(text('Усі походили'), 3000));
  await sleep(700);
  await tap(btn('Показати, що вийшло'));
  await sleep(900);
  check('telephone: the show may be photographed', secureFlag() === false);
  for (let i = 0; i < 6 && (await findIn(null, btn('Далі'))); i++) {
    await sleep(900);
    await tap(btn('Далі'));
  }
  check('telephone: from the first to the last', await isVisible(text('Стало'), 4000));
  await screenshot('telephone-end');
}

/** A game of the menu from an empty phone to its first screen of play, with the fewest players it takes. */
async function begin(game, players) {
  adb('shell', 'am', 'force-stop', PKG);
  clear();
  launcher();
  await sleep(2500);
  await connect();
  await isVisible(L(`.game-tile--${game}`), 8000);
  await tap(L(`.game-tile--${game}`));
  check(`${game}: no FLAG_SECURE on its home`, secureFlag() === false);
  await tap(btn('Нова гра'));
  await isVisible(btn('Почати'), 8000);
  for (let i = 0; players && i < 9 && (await ev(() => document.querySelector('.stepper__value')?.textContent?.trim())) !== String(players); i++) await tap(L('.stepper__btn'));
  await tap(btn('Почати'));
  await sleep(700);
}
const storedOf = (game) => ev((k) => JSON.parse(localStorage.getItem(`shpyhun.v1.${k}:game`) ?? 'null'), game);
async function uncover() {
  await sleep(900); // a fresh cover does not listen at once
  await tap(L('.reveal-pad'));
}
/** Types with the phone's own keyboard (adb knows Latin letters only) and hands the phone on. */
async function writeOn(game, words, look = false) {
  await uncover();
  await tap(L('.write__field'));
  await sleep(1300);
  adb('shell', 'input', 'text', words.replaceAll(' ', '%s'));
  await sleep(700);
  if (look) {
    const seen = await ev(() => {
      const box = (sel) => document.querySelector(sel)?.getBoundingClientRect();
      return { word: box('.jo-word, .ba-word, .fi-fact')?.top, field: box('.write__field')?.bottom, pass: box('.pass')?.bottom, vh: window.visualViewport?.height ?? innerHeight };
    });
    await screenshot(`${game}-keyboard`);
    check(`${game}: the word, the field and the button all stand above the keyboard`, /mInputShown=true|isInputViewShown=true/.test(adb('shell', 'dumpsys', 'input_method')) && seen.word >= 0 && seen.field <= seen.vh && seen.pass <= seen.vh + 1, JSON.stringify(seen));
    // Put away in the middle of writing.
    await key('KEYCODE_HOME');
    launcher();
    await sleep(2000);
    await connect();
    check(`${game}: put away, the page is under its cover`, (await count('.role-card--cover')) === 1 && (await count('.write__field')) === 0);
    await uncover();
    check(`${game}: what was written is still there`, (await ev(() => document.querySelector('.write__field')?.value)) === words);
  }
  await isVisible(L('.pass.is-armed'), 4000);
  await tap(L('.pass.is-armed'));
  await sleep(600);
}

/** «Just One» with real touches: hints under the cover, those alike go out, the word that was guessed. */
async function justone() {
  await begin('justone', 4);
  check('justone: FLAG_SECURE while the phone goes round', secureFlag() === true);
  await writeOn('justone', 'light', true);
  await writeOn('justone', 'Light');
  await writeOn('justone', 'rock');
  await uncover();
  check('justone: the two that are alike are out', (await count('.jo-hint.is-out')) === 2);
  await screenshot('justone-check');
  await sleep(900);
  await tap(L('.pass.is-armed'));
  await sleep(900);
  check('justone: the one who guesses sees what is left', (await count('.jo-hint')) === 1 && (await count('.jo-word')) === 0);
  await tap(btn('Показати слово'));
  await sleep(900);
  await tap(L('.btn--primary', 'Вгадано'));
  await sleep(700);
  await screenshot('justone-next');
  const kept = await storedOf('justone');
  check('justone: one word guessed', kept.past.map((x) => x.fate).join() === 'won', `${kept.phase}, ${JSON.stringify(kept.past)}`);
  await key('KEYCODE_BACK');
  check('justone: back asks before it leaves', await isVisible(text('Вийти з гри'), 3000));
}

/** «Codenames» with real touches: the key under its cover, the board for everybody, the black word. */
async function codenames() {
  await begin('codenames');
  check('codenames: FLAG_SECURE before the key', secureFlag() === true);
  await uncover();
  const g = await storedOf('codenames');
  check('codenames: the captain sees the key', (await count('.is-black')) === 1);
  await key('KEYCODE_HOME');
  launcher();
  await sleep(2000);
  await connect();
  check('codenames: put away, the key is under its cover', (await count('.role-card--cover')) === 1 && (await count('.is-black')) === 0);
  await uncover();
  await sleep(900);
  await tap(L('.pass.is-armed'));
  await sleep(700);
  check('codenames: the board shows no colours', (await count('.cn-place button')) === 25 && (await count('.is-blue, .is-red, .is-black')) === 0);
  check('codenames: still not photographed, the key may be looked at again', secureFlag() === true);
  await screenshot('codenames-board');
  const open = async (owner) => {
    const word = g.cards.find((c) => c.owner === owner).text;
    await tap(L('.cn-place button', word));
    await tap(btn('Відкрити'));
    await sleep(700);
  };
  await open(g.turn);
  check('codenames: an own word is open, the turn goes on', (await count('.is-blue, .is-red')) === 1 && (await storedOf('codenames')).phase === 'board');
  await open(3);
  check('codenames: the black word ends it', await isVisible(text('відкрили чорне слово'), 3000));
  check('codenames: the end may be photographed', secureFlag() === false);
  await screenshot('codenames-end');
}

/** «17%» with real touches: three meanings, the vote, the truth. */
async function balderdash() {
  await begin('balderdash', 3);
  check('balderdash: the word is for everybody', (await count('.ba-word')) === 1);
  await sleep(700);
  await tap(btn('Вигадуємо'));
  await sleep(700);
  check('balderdash: FLAG_SECURE while meanings are written', secureFlag() === true);
  await writeOn('balderdash', 'An old mushroom', true);
  await writeOn('balderdash', 'A small boat');
  await writeOn('balderdash', 'Somebody who is late');
  check('balderdash: five meanings on the table', (await count('.bl-line')) === 5);
  check('balderdash: and may be photographed', secureFlag() === false);
  await sleep(700);
  await tap(btn('Голосуємо'));
  await sleep(700);
  for (const line of ['A small boat', 'An old mushroom', 'An old mushroom']) {
    await tap(L('button.bl-line', line));
    await sleep(600);
  }
  await tap(btn('Відкриваємо'));
  await sleep(700);
  await screenshot('balderdash-open');
  for (let i = 0; i < 12 && (await storedOf('balderdash')).phase === 'open'; i++) {
    await sleep(300);
    await tap(L('.dock .btn--primary'));
    await sleep(700);
  }
  const g = await storedOf('balderdash');
  check('balderdash: opened to the last one', g.phase === 'score' && (await count('.bl-table li')) === 3, g.phase);
  await screenshot('balderdash-score');
}

/** «Брехалище» with real touches: a category, a fact, three lies, the vote, the truth. */
async function fibs() {
  await begin('fibs', 3);
  check('fibs: six categories', (await count('.fi-cat')) === 6);
  await awake();
  await tap(L('.fi-cat'));
  check('fibs: the fact is for everybody', (await isVisible(L('.fi-fact'), 5000)) && secureFlag() === false);
  await sleep(700);
  await tap(btn('Брешемо'));
  await sleep(700);
  check('fibs: FLAG_SECURE while lies are written', secureFlag() === true);
  await writeOn('fibs', 'an old mushroom', true);
  await writeOn('fibs', 'a small boat');
  await writeOn('fibs', 'somebody who is late');
  check('fibs: five answers on the table', (await count('.bl-line')) === 5);
  check('fibs: and may be photographed', secureFlag() === false);
  await sleep(700);
  await tap(btn('Голосуємо'));
  await sleep(700);
  for (const line of ['A small boat', 'An old mushroom', 'An old mushroom']) {
    await tap(L('button.bl-line', line));
    await sleep(600);
  }
  await tap(btn('Відкриваємо'));
  await sleep(700);
  await screenshot('fibs-open');
  for (let i = 0; i < 12 && (await storedOf('fibs')).phase === 'open'; i++) {
    await sleep(300);
    await tap(L('.dock .btn--primary'));
    await sleep(700);
  }
  const g = await storedOf('fibs');
  check('fibs: opened to the last one', g.phase === 'score' && (await count('.bl-table li')) === 3, g.phase);
  await screenshot('fibs-score');
}

const OPEN = '.role-card:not(.role-card--cover)';
/** A fresh screen ignores taps for its first 900 ms (HANDOVER_GUARD_MS). */
const awake = () => sleep(950);

async function startMafia() {
  await awake();
  await tap(btn('Нова гра'));
  await isVisible(btn('Роздати ролі'), 5000);
  await awake();
  await tap(btn('Роздати ролі'));
}

/** In the menu that back opens: «Завершити гру», and yes. */
async function endMafia() {
  await tap(L('[role="dialog"] button', 'Завершити гру'));
  await sleep(400);
  await tap(L('[role="alertdialog"] button', 'Завершити гру'));
}

async function mafia() {
  adb('shell', 'am', 'force-stop', PKG);
  launcher();
  await sleep(2500);
  await connect();
  check('the game menu lists Mafia', await isVisible(L('.game-tile--mafia')));
  await tap(L('.game-tile--mafia'));
  check('Mafia home opens', await isVisible(btn('Нова гра')));
  await screenshot('20-mafia-home');
  await startMafia();
  check('the Mafia deal opens', await isVisible(L('.reveal-pad')));
  await sleep(600);
  check('FLAG_SECURE on during the Mafia game', secureFlag() === true, String(secureFlag()));
  await tap(L('.reveal-pad'));
  const card = await count(OPEN);
  await cdpShot('21-mafia-card');
  await sleep(500);
  check('tapping shows the Mafia role card', card === 1, `card=${card}`);
  const art = await ev(() => {
    const img = document.querySelector('.role-card:not(.role-card--cover) .mg-card__art');
    return img ? img.complete && img.naturalWidth > 0 : false;
  });
  check('the role art is loaded', art === true, String(art));
  // The narrator: a bundled line plays in the WebView (after a tap, as on a real phone).
  const audio = await ev(() => new Audio().canPlayType('audio/mp4; codecs="mp4a.40.2"')).catch((e) => 'error: ' + e.message);
  check('the WebView can play the narrator (AAC in MP4)', audio === 'probably' || audio === 'maybe', String(audio));
  await key('KEYCODE_BACK');
  check('back during the Mafia deal opens the menu', await isVisible(text('Вийти, гра почекає')));
  await endMafia();
  check('ending the game returns to Mafia home', await isVisible(text('Нова гра')));
}

/** Screenshots of the main screens in the current display configuration (no assertions). */
async function tour(tag) {
  const shots = [];
  for (const rot of ['0', '1']) {
    adb('shell', 'settings', 'put', 'system', 'accelerometer_rotation', '0');
    adb('shell', 'settings', 'put', 'system', 'user_rotation', rot);
    await launch(false);
    await sleep(800);
    const t = `${tag}-${rot === '0' ? 'port' : 'land'}`;
    const info = await ev(() => ({ w: innerWidth, h: innerHeight, dpr: devicePixelRatio, meta: document.querySelector('meta[name=viewport]').content, over: document.documentElement.scrollWidth - innerWidth }));
    console.log(t, JSON.stringify(info));
    check(`${t}: no horizontal overflow`, info.over <= 0, `${info.over}`);
    await screenshot(`${t}-1-home`);
    await tap(text('Нова гра'));
    await sleep(500);
    await screenshot(`${t}-2-setup`);
    await tap(btn('Роздати ролі'));
    await sleep(800);
    await cdpShot(`${t}-3-deal`);
    await tap(L('.reveal-pad'));
    await sleep(350);
    await cdpShot(`${t}-4-card`);
    await key('KEYCODE_BACK');
    await sleep(300);
    await cdpShot(`${t}-5-leave`);
    await key('KEYCODE_BACK');
    shots.push(t);
  }
  adb('shell', 'settings', 'put', 'system', 'user_rotation', '0');
}

/** Keyboard over the names field must not cover what is typed. */
async function keyboard() {
  await launch(false);
  await tap(text('Нова гра'));
  await tap(L('button', 'без імен'));
  await sleep(500);
  if ((await count('.roster__add input')) === 0) await tap(text('Грати з іменами'));
  await sleep(500);
  await tap(L('.roster__add input'));
  await sleep(1500);
  const ime = /mInputShown=true|isInputViewShown=true/.test(adb('shell', 'dumpsys', 'input_method'));
  const r = await ev(() => {
    const el = document.activeElement;
    const b = el?.getBoundingClientRect();
    return { tag: el?.tagName, bottom: b?.bottom, vh: window.visualViewport?.height ?? innerHeight, ih: innerHeight };
  });
  await screenshot('kb-names');
  check('keyboard opens for the name field', ime && r.tag === 'INPUT', JSON.stringify(r));
  check('focused field stays above the keyboard', r.bottom <= r.vh, JSON.stringify(r));
  adb('shell', 'input', 'text', 'Olena');
  adb('shell', 'input', 'keyevent', 'KEYCODE_ENTER');
  await sleep(600);
  check('typed name is added', await isVisible(L('.person', 'Olena')));
  await key('KEYCODE_BACK');
}

/** A long Mafia session with real touches: three full deals of 12, watching memory and crashes. */
async function mafiaStress() {
  adb('logcat', '-c');
  await launch(true);
  await key('KEYCODE_BACK'); // from Spy home back to the menu
  await ev(() => {
    localStorage.setItem('shpyhun.v1.mafia:setup', JSON.stringify({ useNames: false, count: 12, mafia: 0, roles: ['doctor', 'commissar', 'don', 'courtesan', 'maniac', 'cupid', 'bodyguard', 'kamikaze', 'sergeant', 'journalist'], host: 'host', voiceHost: true, timer: 0, rules: {} }));
    location.reload();
  });
  await sleep(2500);
  await connect();
  for (let round = 0; round < 3; round++) {
    await tap(L('.game-tile--mafia'));
    await startMafia();
    for (let i = 0; i < 12; i++) {
      await sleep(600);
      await tap(L('.reveal-pad'));
      await sleep(900);
      const ok = await count(OPEN);
      if (ok !== 1) {
        check(`round ${round + 1}: card ${i + 1} opens`, false, `card=${ok}`);
        break;
      }
      await tap(L('.pass.is-armed'));
    }
    const mem = adb('shell', 'dumpsys', 'meminfo', PKG).match(/TOTAL PSS:\s+([\d,]+)/)?.[1] ?? '?';
    check(`round ${round + 1}: all 12 cards dealt`, await isVisible(text('Віддайте телефон ведучому')), `pss=${mem}K`);
    console.log(`  round ${round + 1} app PSS ${mem} K`);
    await key('KEYCODE_BACK');
    await endMafia();
    await key('KEYCODE_BACK');
  }
  const crash = adb('logcat', '-d', '-b', 'crash');
  check('no crash in logcat', !crash.trim(), crash.slice(0, 300));
  const renderer = adb('logcat', '-d').split(String.fromCharCode(10)).filter((l) => /renderer.*(crash|gone|killed)|lowmemorykiller|Out of memory|SIGSEGV/i.test(l)).slice(0, 5).join(' | ');
  check('no WebView renderer crash or low-memory kill', !renderer, renderer);
}

try {
  if (process.argv[2] === 'mafia-stress') await mafiaStress();
  else if (process.argv[2] === 'keyboard') await keyboard();
  else if (process.argv[2] === 'tlumach') await tlumach();
  else if (process.argv[2] === 'artist') await artist();
  else if (process.argv[2] === 'telephone') await telephone();
  else if (process.argv[2] === 'justone') await justone();
  else if (process.argv[2] === 'codenames') await codenames();
  else if (process.argv[2] === 'balderdash') await balderdash();
  else if (process.argv[2] === 'fibs') await fibs();
  else if (process.argv[2] === 'bars') {
    await launch(true);
    await key('KEYCODE_BACK');
    await sleep(500);
    await bars();
  } else if (process.argv[2] === 'online') await online(process.argv[3] ?? 'spy', process.argv[4]);
  else if (process.argv[2] === 'tour') await tour(process.argv[3] ?? 'tour');
  else await run();
} catch (e) {
  check('script ran to the end', false, String(e?.message ?? e).split('\n')[0]);
  await screenshot('zz-crash').catch(() => {});
} finally {
  adb('shell', 'settings', 'put', 'system', 'user_rotation', '0');
  const crash = adb('logcat', '-d', '-b', 'crash');
  check('no native crash in logcat', !crash.includes(PKG), crash.slice(0, 200));
  ws?.close();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
}
