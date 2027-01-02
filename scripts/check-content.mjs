// Validates the built-in content of every game: Spy (src/games/spy/content/uk/*.json), Bunker
// (src/games/bunker/content/uk/*.json, docs/concepts/09-bunker.md §7) and Tlumach
// (src/games/tlumach/content/uk/words-*.txt, docs/concepts/11-tlumach.md §4), the subjects of «Зайвий
// художник» (src/games/artist/content/uk/themes.json, docs/concepts/13-artist.md §6) and the tasks of «Зіпсований
// телефон» (src/games/telephone/content/uk/tasks.json, docs/concepts/16-broken-telephone.md §8).
// Run: npm run check:content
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

/* ─────────────────────────── Bunker ─────────────────────────── */

// The policy, the stop-lists and the bunker UI copy are plain TypeScript; Node strips the types.
const policy = await import('../src/games/bunker/content/policy.ts');
const lint = await import('../src/games/bunker/content/lint.ts');
const { bunker: bunkerCopy } = await import('../src/games/bunker/i18n/uk/index.ts');

let warnings = 0;
const warn = (f, m) => {
  warnings++;
  console.log(`  ! ${f}: ${m}`);
};
const bdir = new URL('../src/games/bunker/content/uk/', import.meta.url);
const bpath = (f) => join(bdir.pathname.replace(/^\/([A-Za-z]:)/, '$1'), f);
const BUNKER_FIELDS = new Set(['format', 'version', 'id', 'name', 'description', 'rating', ...lint.ALL_CATS]);
const TRAIT_FIELDS = new Set(['t', 'm', 'f', 'common', 'v', 'sev']);
const CAT_FIELDS = new Set(['title', 'text', 'years', 'tags']);
const blocked = new Set(lint.FEMININE_BLOCKLIST.map((x) => x.toLocaleLowerCase('uk')));
const bseen = new Map(); // category → key → module id (duplicates across modules)
const bfiles = readdirSync(bdir).filter((f) => f.endsWith('.json'));
const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);

/** Every rule that applies to one text, with its location for messages. */
function checkText(f, where, s, { cap, base, healthBase, catText }) {
  if (typeof s !== 'string' || s.trim() === '') return err(f, `${where}: missing text`);
  for (const p of lint.typographyProblems(s)) if (!(catText && p === 'trailing punctuation')) err(f, `${where}: ${p}: «${s}»`);
  const len = [...s].length;
  if (cap && len > cap) err(f, `${where}: over ${cap} characters (${len}): «${s}»`);
  for (const h of lint.tabooHits(s)) err(f, `${where}: taboo «${h}» in «${s}»`);
  for (const h of lint.pregnancyHits(s)) err(f, `${where}: pregnancy or fertility «${h}» in «${s}»`);
  if (base) for (const h of lint.baseForbiddenHits(s)) err(f, `${where}: alcohol, drugs or crime in the base module «${h}» in «${s}»`);
  if (healthBase) for (const h of lint.baseHealthHits(s)) err(f, `${where}: psychiatric, neurodevelopmental or disability term in base health «${h}» in «${s}»`);
}

for (const f of bfiles) {
  const raw = readFileSync(bpath(f), 'utf8');
  if (raw.charCodeAt(0) === 0xfeff) err(f, 'BOM');
  let m;
  try {
    m = JSON.parse(raw);
  } catch (e) {
    err(f, 'invalid JSON ' + e.message);
    continue;
  }
  for (const k of Object.keys(m)) if (!BUNKER_FIELDS.has(k)) err(f, `unknown field ${k}`);
  if (m.format !== 'shpyhun-bunker') err(f, 'format must be shpyhun-bunker');
  if (m.version !== 1) err(f, 'version must be 1');
  if (m.id + '.json' !== f) err(f, 'id ≠ file name');
  if (m.rating !== 'base' && m.rating !== '16') err(f, 'rating must be base or 16');
  const base = m.rating === 'base';
  const rating = base ? 'base' : '16';
  checkText(f, 'name', m.name, { cap: lint.CAPS.name });
  checkText(f, 'description', m.description, { cap: lint.CAPS.description, catText: true, base });
  for (const t of [m.name, m.description]) for (const h of policy.warHits(t ?? '')) err(f, `war-adjacent «${h}» in «${t}»`);

  for (const cat of lint.ALL_CATS) {
    const items = m[cat];
    if (!Array.isArray(items)) {
      err(f, `${cat}: missing list`);
      continue;
    }
    const local = new Set();
    if (!bseen.has(cat)) bseen.set(cat, new Map());
    const across = bseen.get(cat);
    const values = { '-1': 0, 0: 0, 1: 0 };
    const sev = [0, 0, 0, 0];
    items.forEach((it, i) => {
      const where = `${cat}[${i}]`;
      if (typeof it !== 'object' || it === null || Array.isArray(it)) return err(f, `${where}: not an object`);
      let texts;
      if (cat === 'catastrophe') {
        for (const k of Object.keys(it)) if (!CAT_FIELDS.has(k)) err(f, `${where}: unknown field ${k}`);
        checkText(f, where + '.title', it.title, { cap: lint.CAPS.catTitle, base });
        checkText(f, where + '.text', it.text, { cap: lint.CAPS.catText, base, catText: true });
        if (it.years !== undefined && !(Number.isInteger(it.years) && it.years >= 1 && it.years <= 99)) err(f, `${where}: bad years`);
        const tags = it.tags ?? ['інше'];
        if (!Array.isArray(tags) || tags.length === 0) err(f, `${where}: tags must be a non-empty list`);
        else for (const tg of tags) if (!policy.CATASTROPHE_TAGS.includes(tg)) err(f, `${where}: unknown tag ${tg}`);
        if (!(Array.isArray(tags) && policy.isWarTagged(tags))) {
          for (const h of [...policy.warHits(it.title ?? ''), ...policy.warHits(it.text ?? '')]) err(f, `${where}: war-adjacent «${h}» outside a війна-tagged catastrophe`);
        }
        texts = [it.title];
      } else if (cat === 'feature' || cat === 'threat') {
        for (const k of Object.keys(it)) if (k !== 't') err(f, `${where}: unknown field ${k}`);
        checkText(f, where, it.t, { cap: cat === 'feature' ? lint.CAPS.feature : lint.CAPS.threat, base });
        for (const h of policy.warHits(it.t ?? '')) err(f, `${where}: war-adjacent «${h}» in «${it.t}»`);
        texts = [it.t];
      } else {
        for (const k of Object.keys(it)) if (!TRAIT_FIELDS.has(k)) err(f, `${where}: unknown field ${k}`);
        const cap = cat === 'body' ? lint.CAPS.body : lint.CAPS.trait;
        const paired = it.m !== undefined || it.f !== undefined;
        if (paired && it.t !== undefined) err(f, `${where}: both t and m/f`);
        if (paired && (typeof it.m !== 'string' || typeof it.f !== 'string')) err(f, `${where}: m and f go together`);
        if (paired && it.m === it.f) err(f, `${where}: m === f (use t with common)`);
        if (!paired && it.t === undefined) err(f, `${where}: missing text`);
        if (cat === 'profession' && !paired && it.common !== true) err(f, `${where}: a profession needs m + f, or t with common: true`);
        if (it.common !== undefined && (cat !== 'profession' || it.common !== true || paired)) err(f, `${where}: common is only for a profession's t`);
        if (typeof it.f === 'string' && blocked.has(it.f.toLocaleLowerCase('uk'))) err(f, `${where}: «${it.f}» is on the feminine-form blocklist`);
        if (it.v !== undefined && ![-1, 0, 1].includes(it.v)) err(f, `${where}: bad v`);
        if (it.sev !== undefined && (cat !== 'health' || ![0, 1, 2, 3].includes(it.sev))) err(f, `${where}: bad sev`);
        texts = paired ? [it.m, it.f] : [it.t];
        for (const s of texts) {
          checkText(f, where, s, { cap, base, healthBase: base && cat === 'health' });
          for (const h of policy.warHits(s ?? '')) err(f, `${where}: war-adjacent «${h}» in «${s}»`);
          if ([...(s ?? '')].length > cap - 4 && [...(s ?? '')].length <= cap) warn(f, `${where}: within 4 of the cap: «${s}»`);
        }
        if (!paired && (cat === 'profession' || cat === 'fact')) {
          const g = lint.genderedWords(it.t ?? '');
          if (g.length) warn(f, `${where}: neutral text looks gendered (${g.join(', ')}): «${it.t}»`);
        }
        values[String(it.v ?? 0)]++;
        if (cat === 'health') sev[it.sev ?? 1]++;
      }
      for (const s of texts) {
        if (typeof s !== 'string') continue;
        const k = key(s);
        if (local.has(k)) err(f, `${where}: duplicate «${s}»`);
        local.add(k);
        if (across.has(k) && across.get(k) !== m.id) err(f, `${where}: «${s}» is also in ${across.get(k)}`);
        else across.set(k, m.id);
      }
    });
    const min = lint.MINIMUMS[rating][cat];
    const target = lint.TARGETS[rating][cat];
    if (items.length < min) err(f, `${cat}: ${items.length} items, the minimum is ${min}`);
    else if (items.length < target) warn(f, `${cat}: ${items.length} of ${target} target items`);
    if (lint.TRAIT_CATS.includes(cat) && items.length >= 10) {
      for (const v of ['1', '0', '-1']) {
        const share = pct(values[v], items.length);
        if (share < 20 || share > 45) warn(f, `${cat}: v=${v} share ${share} % (want 20–45 %)`);
      }
    }
    if (cat === 'health' && items.length) {
      if (pct(sev[0], items.length) < 30) warn(f, `health: sev 0 share ${pct(sev[0], items.length)} % (want ≥ 30 %)`);
      if (pct(sev[3], items.length) > 10) warn(f, `health: sev 3 share ${pct(sev[3], items.length)} % (want ≤ 10 %)`);
    }
  }
}

// The bunker UI copy: the war lint and the taboo list over every message.
const walk = (o, path) =>
  typeof o === 'string'
    ? [[path, o]]
    : Object.entries(o).flatMap(([k, v]) => walk(v, path ? `${path}.${k}` : k));
for (const [path, s] of walk(bunkerCopy, 'bunker')) {
  for (const h of policy.warHits(s)) err('i18n', `${path}: war-adjacent «${h}» in «${s}»`);
  for (const h of lint.tabooHits(s)) err('i18n', `${path}: taboo «${h}» in «${s}»`);
  if (lint.BAD_APOSTROPHE.test(s)) err('i18n', `${path}: wrong apostrophe in «${s}»`);
}

/* ─────────────────────────── Tlumach ─────────────────────────── */

// Word lists of «Alias» (docs/concepts/11-tlumach.md §4). `node scripts/check-content.mjs starts`
// also lists the pairs of words that begin alike, for the human review: with thousands of words there
// are many, and the game keeps such a pair out of one turn (`drawWord` in logic/words.ts).
const words = await import('../src/games/tlumach/content/lint.ts');
const tdir = new URL('../src/games/tlumach/content/uk/', import.meta.url);
const showStarts = process.argv.includes('starts');
const wordLevel = new Map(); // normalised word → level
const allWords = [];
let tfiles = 0;
for (const level of words.LEVELS) {
  const f = `words-${level}.txt`;
  let list;
  try {
    const raw = readFileSync(new URL(f, tdir), 'utf8');
    if (raw.charCodeAt(0) === 0xfeff) err(f, 'BOM');
    if (raw.includes('\r')) err(f, 'line ends must be LF');
    if (!raw.endsWith('\n')) err(f, 'the last line must end too');
    list = raw.trimEnd().split('\n');
  } catch (e) {
    err(f, 'unreadable: ' + e.message);
    continue;
  }
  tfiles++;
  for (const w of list) {
    for (const p of words.wordProblems(w)) err(f, `«${w}»: ${p}`);
    for (const h of policy.warHits(w)) err(f, `war-adjacent «${h}» in «${w}»`);
    const k = key(w);
    if (wordLevel.has(k)) err(f, `duplicate «${w}» (also in ${wordLevel.get(k)})`);
    else wordLevel.set(k, level);
    allWords.push([w, level]);
  }
  if (list.length < words.MINIMUMS[level]) err(f, `${list.length} words, the minimum is ${words.MINIMUMS[level]}`);
  else if (list.length < words.TARGETS[level]) warn(f, `${list.length} of ${words.TARGETS[level]} target words`);
}
if (showStarts) {
  const ok = new Set(words.SAME_START_OK.flatMap(([a, b]) => [`${a}|${b}`, `${b}|${a}`]));
  const sorted = [...allWords].sort((a, b) => a[0].localeCompare(b[0], 'uk'));
  let alike = 0;
  // Words that begin alike are neighbours once sorted; a window is enough and keeps this fast.
  sorted.forEach(([a, la], i) => {
    for (const [b, lb] of sorted.slice(i + 1, i + 12)) {
      if (!words.sameStart(a, b) || ok.has(`${a}|${b}`)) continue;
      alike++;
      console.log(`  ~ begins alike: «${a}» (${la}) / «${b}» (${lb})`);
    }
  });
  console.log(`  ${alike} pair(s) of words begin alike`);
}

/* ─────────────────────────── Artist ─────────────────────────── */

// Subjects of «Зайвий художник» (docs/concepts/13-artist.md §6): one file, a list of themes.
const artist = await import('../src/games/artist/content/lint.ts');
{
  const f = 'themes.json';
  const url = new URL('../src/games/artist/content/uk/themes.json', import.meta.url);
  let themes = [];
  try {
    themes = JSON.parse(readFileSync(url, 'utf8'));
  } catch (e) {
    err(f, 'unreadable: ' + e.message);
  }
  if (themes.length < artist.THEMES_MIN) err(f, `${themes.length} themes, the minimum is ${artist.THEMES_MIN}`);
  const seen = new Map();
  const ids = new Set();
  for (const { id, name, words: list } of themes) {
    if (!/^[a-z]{1,20}$/.test(id) || ids.has(id)) err(f, `bad or repeated id «${id}»`);
    ids.add(id);
    if (typeof name !== 'string' || !name || name.length > 24) err(f, `bad name of «${id}»`);
    if (list.length < artist.WORDS_MIN) err(f, `${name}: ${list.length} subjects, the minimum is ${artist.WORDS_MIN}`);
    for (const w of list) {
      for (const p of artist.subjectProblems(w)) err(f, `${name}: «${w}»: ${p}`);
      if (typeof w !== 'string') continue;
      for (const h of policy.warHits(w)) err(f, `war-adjacent «${h}» in «${w}»`);
      if (seen.has(key(w))) err(f, `«${w}» is in «${seen.get(key(w))}» and in «${name}»`);
      seen.set(key(w), name);
    }
  }
  if (seen.size < artist.SUBJECTS_MIN) err(f, `${seen.size} subjects, the minimum is ${artist.SUBJECTS_MIN}`);
}

/* ─────────────────────────── Telephone ─────────────────────────── */

// Tasks of «Зіпсований телефон»: somebody and what they do; every pair of the two halves is a task.
const telephone = await import('../src/games/telephone/content/lint.ts');
{
  const f = 'tasks.json';
  let tasks = {};
  try {
    tasks = JSON.parse(readFileSync(new URL('../src/games/telephone/content/uk/tasks.json', import.meta.url), 'utf8'));
  } catch (e) {
    err(f, 'unreadable: ' + e.message);
  }
  for (const [half, least, problems] of [
    ['who', telephone.WHO_MIN, telephone.whoProblems],
    ['what', telephone.WHAT_MIN, telephone.whatProblems],
  ]) {
    const list = tasks[half] ?? [];
    if (list.length < least) err(f, `${half}: ${list.length} lines, the minimum is ${least}`);
    const seen = new Set();
    for (const w of list) {
      for (const p of problems(w)) err(f, `«${w}»: ${p}`);
      if (typeof w !== 'string') continue;
      for (const h of policy.warHits(w)) err(f, `war-adjacent «${h}» in «${w}»`);
      if (seen.has(key(w))) err(f, `«${w}» stands twice`);
      seen.add(key(w));
    }
  }
}

/* ─────────────────────────── Lists of single words: «Just One» ─────────────────────────── */

const { wordProblems } = await import('../src/core/logic/word-lint.ts');
const { listOfLines } = await import('../src/core/logic/lines.ts');
for (const [game, least, longest] of [['justone', 800, 16], ['codenames', 500, 10]]) {
  const f = `${game}/words.txt`;
  const list = listOfLines(readFileSync(new URL(`../src/games/${game}/content/uk/words.txt`, import.meta.url), 'utf8'));
  if (list.length < least) err(f, `${list.length} words, the minimum is ${least}`);
  const seen = new Set();
  for (const w of list) {
    for (const p of wordProblems(w, longest)) err(f, `«${w}»: ${p}`);
    for (const h of policy.warHits(w)) err(f, `war-adjacent «${h}» in «${w}»`);
    if (seen.has(key(w))) err(f, `«${w}» stands twice`);
    seen.add(key(w));
  }
}

/* ─────────────────────────── «17%»: a rare word and what it means ─────────────────────────── */

{
  const f = 'balderdash/words.txt';
  const list = listOfLines(readFileSync(new URL('../src/games/balderdash/content/uk/words.txt', import.meta.url), 'utf8')).map((l) => l.split(' | '));
  if (list.length < 260) err(f, `${list.length} words, the minimum is 260`);
  const [words, meanings] = [new Set(), new Set()];
  for (const [w, means = '', ...rest] of list) {
    if (rest.length) err(f, `«${w}»: more than one « | »`);
    for (const p of wordProblems(w, 14)) err(f, `«${w}»: ${p}`);
    // A real meaning must not be known by its looks: written like the players write theirs.
    if (!/^[А-ЯІЇЄҐ][^\n]{11,89}$/.test(means) || /[.!]$/.test(means)) err(f, `«${w}»: a meaning is 12–90 letters, a capital first and no full stop`);
    if (/['"]|[a-z]| - /i.test(means)) err(f, `«${w}»: a quote, a hyphen or a Latin letter in «${means}»`);
    if (key(means).includes(key(w).slice(0, 5))) err(f, `«${w}»: the meaning says the word itself`);
    for (const h of [...policy.warHits(w), ...policy.warHits(means)]) err(f, `war-adjacent «${h}» in «${w}»`);
    if (words.has(key(w)) || meanings.has(key(means))) err(f, `«${w}» stands twice`);
    words.add(key(w));
    meanings.add(key(means));
  }
}

/* ─────────────────────────── «Брехалище»: facts with a gap ─────────────────────────── */

{
  // The sources and the proofs are in docs/facts (scripts/facts-check.mjs); here is what the game carries of them.
  const { forGame, sourceOf, targetOf } = await import('./facts.mjs');
  const { tooClose } = await import('../src/games/fibs/logic/close.ts');
  const { fibs } = await import('../src/games/fibs/i18n/uk/index.ts');
  const files = readdirSync(targetOf('uk')).filter((f) => f.endsWith('.txt'));
  const some = (s = '') => s.split(';').map((x) => x.trim()).filter(Boolean);
  // Facts with a word that looks like war («ядерний реактор», a goat with an army rank), read by a person and left in.
  const read = new Set(readFileSync(new URL('../docs/facts/war-words-read.txt', import.meta.url), 'utf8').split(/\r?\n/).filter((l) => l && !l.startsWith('#')));
  const facts = new Map();
  let total = 0;
  for (const cat of Object.keys(fibs.cats)) if (!files.includes(`${cat}.txt`)) err('fibs', `no facts for «${fibs.cats[cat]}» (${cat}.txt)`);
  for (const file of files) {
    const f = `fibs/${file}`;
    if (!fibs.cats[file.slice(0, -4)]) err(f, 'no such category');
    const text = readFileSync(new URL(file, targetOf('uk')), 'utf8');
    if (text !== forGame(readFileSync(new URL(file, sourceOf('uk')), 'utf8'))) err(f, 'is not what docs/facts says: run `npm run facts`');
    const list = listOfLines(text).map((l) => l.split(' | '));
    total += list.length;
    if (list.length < 70) err(f, `${list.length} facts, the minimum is 70`);
    for (const [said, answer = '', also = '', lies = ''] of list) {
      const fact = { text: said, answer, also: some(also), lies: some(lies) };
      const bad = (what) => err(f, `«${said}»: ${what}`);
      if (said.split('___').length !== 2 || said.length < 25 || said.length > 150) bad('one gap and 25–150 letters');
      if (/[.…]$/.test(said) || /[.;,]$/.test(answer)) bad('a full stop or a comma at the end');
      if (fact.lies.length !== 4 || new Set(fact.lies.map(key)).size !== 4) bad('four different lies');
      for (const x of [answer, ...fact.lies]) if (!x || x.length > 32) bad(`«${x}» is not of 1–32 letters`);
      // The app would refuse a player who wrote it: then it must not lie there as the app's own either.
      for (const l of fact.lies) if (tooClose(l, fact)) bad(`the lie «${l}» is as good as the truth`);
      if (!tooClose(answer, fact)) bad('the answer itself is not known for the truth');
      if (/["'ʼ`]| - /.test([said, answer, ...fact.lies].join(' '))) bad('a straight quote, another apostrophe or a hyphen for a dash');
      if (!read.delete(said)) for (const h of [said, answer, ...fact.lies].flatMap((x) => policy.warHits(x))) bad(`war-adjacent «${h}»`);
      if (facts.has(key(said))) bad(`stands in ${facts.get(key(said))} as well`);
      facts.set(key(said), file);
    }
  }
  for (const said of read) err('fibs', `docs/facts/war-words-read.txt has a fact that is not there: «${said}»`);
  if (total < 2000) err('fibs', `${total} facts, the minimum is 2000`);
  console.log(`«Брехалище»: ${total} facts in ${files.length} categories`);
}

/* ─────────────────────────── Spy: «Схоже слово» ─────────────────────────── */

const { NEAR_PAIRS } = await import('../src/games/spy/content/uk/near.ts');
const near = await import('../src/games/spy/content/near-lint.ts');
{
  const f = 'near.ts';
  if (NEAR_PAIRS.length < near.PAIRS_MIN) err(f, `${NEAR_PAIRS.length} pairs, the minimum is ${near.PAIRS_MIN}`);
  const seen = new Set();
  for (const pair of NEAR_PAIRS) {
    for (const p of near.pairProblems(pair)) err(f, `${pair.join(' / ')}: ${p}`);
    for (const w of pair) {
      for (const h of policy.warHits(w)) err(f, `war-adjacent «${h}» in «${w}»`);
      if (seen.has(key(w))) err(f, `«${w}» stands in two pairs`);
      seen.add(key(w));
    }
  }
}

/* ─────────────────────────── Other languages ─────────────────────────── */

// The rules above are for Ukrainian. Content in another language comes with rules of its own
// (docs/I18N.md, «Content»); until this script knows them, it must not pass unchecked.
const { OTHERS, checkLanguage } = await import('./check-content-languages.mjs');
const CHECKED = new Set(['uk', ...OTHERS]);
for (const lang of OTHERS) await checkLanguage(lang, err);
const games = new URL('../src/games/', import.meta.url);
for (const game of readdirSync(games, { withFileTypes: true }).filter((d) => d.isDirectory())) {
  let langs = [];
  try {
    langs = readdirSync(new URL(`${game.name}/content/`, games), { withFileTypes: true }).filter((d) => d.isDirectory());
  } catch {
    continue; // a game without content
  }
  for (const l of langs) if (!CHECKED.has(l.name)) err(`${game.name}/content/${l.name}`, 'no rules for this language in scripts/check-content.mjs');
}

console.log(`${files.length + bfiles.length + tfiles + 2} modules checked, ${errors} error(s), ${warnings} warning(s).`);
process.exit(errors ? 1 : 0);
