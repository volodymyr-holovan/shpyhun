// Copies package.json "version" into the iOS project (Android reads it in app/build.gradle).
// MARKETING_VERSION = x.y.z, CURRENT_PROJECT_VERSION = x*10000 + y*100 + z (same as Android versionCode).
import { readFileSync, writeFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
if (!m) throw new Error(`package.json version must be x.y.z, got ${version}`);
const code = Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3]);
const file = 'ios/App/App.xcodeproj/project.pbxproj';
const src = readFileSync(file, 'utf8');
const out = src
  .replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${version};`)
  .replace(/CURRENT_PROJECT_VERSION = [^;]+;/g, `CURRENT_PROJECT_VERSION = ${code};`);
if (out !== src) writeFileSync(file, out);
console.log(`iOS version ${version} (${code})`);
