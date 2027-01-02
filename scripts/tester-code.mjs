// Makes a new testers' code (docs/RELEASING.md, «The test version») and writes its hash into the app.
// The code itself is printed once and stands nowhere in the repository: keep it, hand it out.
//   node scripts/tester-code.mjs
import { pbkdf2Sync, randomInt } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const FILE = 'src/core/platform/tester.ts';
// The symbols of new room codes (src/core/logic/room-code.ts): nothing that passes for something else.
const SYMBOLS = 'ABCEKMPTX2345679';
const src = readFileSync(FILE, 'utf8');
const salt = /const SALT = '([^']+)'/.exec(src)[1];
const rounds = Number(/const ROUNDS = ([\d_]+)/.exec(src)[1].replaceAll('_', ''));
let code;
do code = Array.from({ length: 10 }, () => SYMBOLS[randomInt(SYMBOLS.length)]).join('');
while (/[A-Z]{3}/.test(code) || !/\d/.test(code.slice(0, 5)) || !/\d/.test(code.slice(5)));
const hash = pbkdf2Sync(code, salt, rounds, 32, 'sha256').toString('base64');
writeFileSync(FILE, src.replace(/const CODE_HASH = '[^']*'/, `const CODE_HASH = '${hash}'`));
console.log(`${code.slice(0, 5)}-${code.slice(5)}`);
