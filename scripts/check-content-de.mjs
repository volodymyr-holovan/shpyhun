// The rules for the German content (docs/concepts/24-german.md), called by scripts/check-content.mjs. Made for
// German: nouns have their capital, quotes are „…“, a dash is –, and nothing is checked against Ukrainian.
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const games = new URL('../src/games/', import.meta.url);
const text = (p) => readFileSync(new URL(p, games), 'utf8');
const lines = (p) => text(p).split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#'));
const low = (s) => s.toLocaleLowerCase('de').replace(/\s+/g, ' ').trim();
/** What no line of any list may have. */
const BAD = [
  [/\p{Script=Cyrillic}/u, 'Cyrillic'],
  [/[«»"`´]/, 'wrong quotes'],
  [/—/, 'em dash'],
  [/'/, 'straight apostrophe'],
  [/\s{2}|^\s|\s$/, 'spacing'],
  [/[\u00ad\u200b-\u200f\u2060\ufeff]/, 'invisible character'],
  // As in Ukrainian: nothing of the war in a party game.
  [/\b(Krieg|Soldat|Panzer|Rakete?nangriff|Bombe|Granate|Maschinengewehr|Drohne|Armee|Waffe(?!l))\w*/u, 'war'],
];

/** Runs every rule; `err(file, message)`, `warn(file, message)`. */
export async function checkGerman(err, warn) {
  const list = (f, items, { max, min = 0 }) => {
    const seen = new Map();
    for (const x of items) {
      for (const [re, what] of BAD) if (re.test(x)) err(f, `${what}: „${x}“`);
      if (x.length > max) err(f, `${x.length} characters, at most ${max}: „${x}“`);
      if (seen.has(low(x))) err(f, `twice: „${x}“`);
      seen.set(low(x), x);
    }
    if (items.length < min) err(f, `${items.length} lines, at least ${min}`);
  };

  // Spion
  const sets = readdirSync(new URL('spy/content/de/', games)).filter((f) => f.endsWith('.json'));
  const index = text('spy/content/de/index.ts');
  const places = [];
  for (const f of sets) {
    const m = JSON.parse(text(`spy/content/de/${f}`));
    if (`${m.id}.json` !== f) err(f, 'id ≠ file name');
    if (!index.includes(`'${m.id}'`)) err(f, 'is not in the order of index.ts');
    if (!['місця', 'тварини', 'країни', 'їжа', 'інше'].includes(m.tag)) err(f, `tag ${m.tag}`);
    if (![1, 2, 3].includes(m.difficulty)) err(f, 'difficulty must be 1, 2 or 3');
    if (!m.name || m.name.length > 28) err(f, 'name length');
    list(f, m.locations, { max: 28, min: 20 });
    places.push(...m.locations);
  }
  if (sets.length < 10) err('spy/content/de', 'at least 10 sets');
  list('spy/content/de, all sets', places, { max: 28 });

  // Alias
  const words = ['easy', 'normal', 'hard'].flatMap((l) => lines(`tlumach/content/de/words-${l}.txt`));
  list('tlumach/content/de', words, { max: 24, min: 9500 });
  list('tlumach/content/de/teams.ts', (await import(new URL('tlumach/content/de/teams.ts', games))).TEAMS, { max: 16, min: 30 });

  // Kunstfälscher, Stille Post
  const themes = JSON.parse(text('artist/content/de/themes.json'));
  const all = Array.isArray(themes) ? themes : themes.themes;
  for (const t of all) {
    const items = Object.values(t).find((v) => Array.isArray(v));
    if (!/^[a-z-]{1,24}$/.test(t.id)) err('artist/content/de', `id ${t.id}`);
    list(`artist/content/de ${t.id}`, items, { max: 20, min: 40 });
  }
  const tasks = JSON.parse(text('telephone/content/de/tasks.json'));
  for (const [k, v] of Object.entries(tasks)) if (Array.isArray(v) && typeof v[0] === 'string') list(`telephone/content/de ${k}`, v, { max: 60, min: 150 });

  // Just One, Codenames, 17 %
  list('justone/content/de', lines('justone/content/de/words.txt'), { max: 16, min: 600 });
  list('codenames/content/de', lines('codenames/content/de/words.txt'), { max: 12, min: 400 });
  if (!existsSync(new URL('balderdash/content/de/words.txt', games))) err('balderdash/content/de', 'no words');
  else list('balderdash/content/de', lines('balderdash/content/de/words.txt'), { max: 160, min: 150 });

  // Bunker
  for (const f of ['base.json', 'adult.json']) {
    const deck = JSON.parse(text(`bunker/content/de/${f}`));
    for (const [cat, v] of Object.entries(deck)) {
      if (!Array.isArray(v)) continue;
      const said = v.map((c) => (typeof c === 'string' ? c : (c.m ?? c.text ?? c.name ?? c.title ?? ''))).filter(Boolean);
      const seen = new Set();
      for (const s of said) {
        for (const [re, what] of BAD) if (what !== 'war' && re.test(s)) err(`bunker/${f} ${cat}`, `${what}: „${s}“`);
        if (seen.has(low(s))) err(`bunker/${f} ${cat}`, `twice: „${s}“`);
        seen.add(low(s));
      }
    }
  }
  void warn;
}
