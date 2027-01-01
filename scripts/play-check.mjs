// Looks into the bundle for Google Play (docs/PLAY-MARKET.md): what Play forbids must not be in it.
// Usage: scripts/android-build.sh play, then: node scripts/play-check.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';

const AAB = 'android/app/build/outputs/bundle/playRelease/app-play-release.aab';
const unzip = (...a) => execFileSync('unzip', a, { maxBuffer: 1 << 28 });
const files = unzip('-Z1', AAB).toString('utf8').split(/\r?\n/);
// A protobuf: the names in it are plain text.
const manifest = unzip('-p', AAB, 'base/manifest/AndroidManifest.xml').toString('latin1');
const code = files.filter((f) => /\.dex$/.test(f)).map((f) => unzip('-p', AAB, f).toString('latin1')).join('');
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const permissions = [...new Set(manifest.match(/android\.permission\.[A-Z_]+/g) ?? [])].sort();

let bad = 0;
const check = (what, ok, more = '') => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok ' : 'BAD'} ${what}${more && `: ${more}`}`);
};
// DUMP is not asked for: it guards a receiver of androidx.profileinstaller, so that only the system may call it.
const asked = permissions.filter((p) => p !== 'android.permission.DUMP');
check('only these permissions', asked.join() === 'android.permission.INTERNET,android.permission.VIBRATE', asked.join(', '));
check('no updater in the code', !code.includes('UpdaterPlugin') && !code.includes('application/vnd.android.package-archive'));
check(`the version of package.json`, manifest.includes(version), version);
check('signed', files.some((f) => /^META-INF\/.*\.RSA$/.test(f)));
check('no native libraries', !files.some((f) => /\.so$/.test(f)));
check('the web part is there', files.some((f) => f.endsWith('assets/public/index.html')) && files.some((f) => f.endsWith('assets/public/privacy.html')));
const mb = statSync(AAB).size / 1048576;
check('smaller than Play allows (200 MB)', mb < 200, `${mb.toFixed(1)} MB`);
process.exit(bad ? 1 : 0);
