// Validates the built-in modules (src/games/spy/content/uk/*.json). Run: npm run check:content
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = new URL('../src/games/spy/content/uk/', import.meta.url);
const TAGS = new Set(['місця', 'тварини', 'країни', 'їжа', 'інше']);
const RQ = String.fromCodePoint(0x2019);
const BAD_APOS = /['`ʼ´‘]/;
const INVISIBLE = new RegExp('[' + [[0, 8], [11, 12], [14, 31], [127, 159], [0xad, 0xad], [0x200b, 0x200f], [0x202a, 0x202e], [0x2060, 0x206f], [0xfeff, 0xfeff]].map(([a, b]) => String.fromCodePoint(a) + '-' + String.fromCodePoint(b)).join('') + ']');

const key = (s) => s.toLocaleLowerCase('uk').split(RQ).join('').replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim();

let errors = 0;
const err = (f, m) => {
  errors++;
  console.log(`✗ ${f}: ${m}`);
};
const seen = new Map();
const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
for (const f of files) {
  const raw = readFileSync(join(dir.pathname.replace(/^\/([A-Za-z]:)/, '$1'), f), 'utf8');
  if (raw.charCodeAt(0) === 0xfeff) err(f, 'BOM');
  let m;
  try {
    m = JSON.parse(raw);
  } catch (e) {
    err(f, 'invalid JSON ' + e.message);
    continue;
  }
  const keys = Object.keys(m).sort().join(',');
  if (keys !== 'description,difficulty,id,locations,name,tag') err(f, 'fields: ' + keys);
  // 1 easy (everyone, kids too), 2 medium (general adult knowledge), 3 hard (needs some specific knowledge).
  if (![1, 2, 3].includes(m.difficulty)) err(f, 'difficulty must be 1, 2 or 3');
  if (m.id + '.json' !== f) err(f, 'id ≠ file name');
  if (!/^[a-z0-9-]+$/.test(m.id)) err(f, 'bad id');
  if (typeof m.name !== 'string' || m.name.length < 2 || m.name.length > 28) err(f, 'name length');
  if (typeof m.description !== 'string' || m.description.length > 70) err(f, 'description length ' + m.description?.length);
  if (!TAGS.has(m.tag)) err(f, 'tag ' + m.tag);
  if (!Array.isArray(m.locations) || m.locations.length < 12) err(f, 'too few locations');
  const local = new Set();
  for (const l of m.locations ?? []) {
    if (typeof l !== 'string') {
      err(f, 'non-string location');
      continue;
    }
    if (l !== l.trim() || /\s{2}/.test(l)) err(f, `spacing: «${l}»`);
    if (l.length > 28) err(f, `too long: «${l}»`);
    if (BAD_APOS.test(l)) err(f, `apostrophe: «${l}»`);
    if (INVISIBLE.test(l)) err(f, `invisible char: «${l}»`);
    if (/[.!?,;:]$/.test(l)) err(f, `trailing punctuation: «${l}»`);
    if (l[0] !== l[0].toLocaleUpperCase('uk')) err(f, `lowercase start: «${l}»`);
    const k = key(l);
    if (local.has(k)) err(f, `duplicate: «${l}»`);
    local.add(k);
    if (seen.has(k) && seen.get(k) !== m.id) console.log(`  ~ cross-module: «${l}» in ${seen.get(k)} and ${m.id}`);
    else seen.set(k, m.id);
  }
  for (const t of [m.name, m.description]) if (typeof t === 'string' && BAD_APOS.test(t)) err(f, `apostrophe in text: «${t}»`);
}
console.log(`${files.length} modules checked, ${errors} error(s).`);
process.exit(errors ? 1 : 0);
