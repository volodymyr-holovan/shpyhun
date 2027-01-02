// The rules for the content of the other languages (docs/concepts/24-german.md, 26-english.md), called by
// scripts/check-content.mjs. Each list is made for its language, so nothing is compared with the Ukrainian one.
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const games = new URL('../src/games/', import.meta.url);
const text = (p) => readFileSync(new URL(p, games), 'utf8');
const lines = (p) => text(p).split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#'));
/** What no line of any list may have, in whatever language. */
const ALWAYS = [
  [/\p{Script=Cyrillic}/u, 'Cyrillic'],
  [/—/, 'em dash'],
  [/'/, 'straight apostrophe'],
  [/\s{2}|^\s|\s$/, 'spacing'],
  [/[\u00ad\u200b-\u200f\u2060\ufeff]/, 'invisible character'],
];
/** How each language writes; `war`: as in Ukrainian, nothing of the war in a party game. */
const RULES = {
  // Nouns have their capital, quotes are „…“, a dash is –.
  de: { bad: [[/[«»"`´]/, 'wrong quotes']], war: /\b(Krieg|Soldat|Panzer|Rakete?nangriff|Bombe|Granate|Maschinengewehr|Drohne|Armee|Waffe(?!l))\w*/u, team: 16 },
  // Quotes are “…”, and there is no dash at all between words.
  en: { bad: [[/[«»"`´„]/, 'wrong quotes'], [/ [-–] /, 'a dash']], war: /\b(wars?|soldiers?|tanks?|missiles?|bombs?|bombers?|grenades?|machine guns?|drones?|army|armies|weapons?|rifles?|troops|battlefields?)\b/i, team: 14 },
};
/** Words that look like the war and are not. */
const READ = { de: [], en: ['fish tank', 'septic tank', 'oxygen tank', 'think tank', 'tug of war'] };

export const OTHERS = Object.keys(RULES);

/** Runs every rule; `err(file, message)`. */
export async function checkLanguage(lang, err) {
  const { bad, war, team } = RULES[lang];
  const BAD = [...ALWAYS, ...bad, [war, 'war']];
  const low = (s) => s.toLocaleLowerCase(lang).replace(/\s+/g, ' ').trim();
  const wrong = (x) => BAD.filter(([re, what]) => re.test(x) && !(what === 'war' && READ[lang].includes(low(x)))).map(([, what]) => what);
  const list = (f, items, { max, min = 0 }) => {
    const seen = new Map();
    for (const x of items) {
      for (const what of wrong(x)) err(f, `${what}: „${x}“`);
      if (x.length > max) err(f, `${x.length} characters, at most ${max}: „${x}“`);
      if (seen.has(low(x))) err(f, `twice: „${x}“`);
      seen.set(low(x), x);
    }
    if (items.length < min) err(f, `${items.length} lines, at least ${min}`);
  };

  // Spy
  const sets = readdirSync(new URL(`spy/content/${lang}/`, games)).filter((f) => f.endsWith('.json'));
  const index = text(`spy/content/${lang}/index.ts`);
  const places = [];
  for (const f of sets) {
    const m = JSON.parse(text(`spy/content/${lang}/${f}`));
    if (`${m.id}.json` !== f) err(f, 'id ≠ file name');
    if (!index.includes(`'${m.id}'`)) err(f, 'is not in the order of index.ts');
    if (!['місця', 'тварини', 'країни', 'їжа', 'інше'].includes(m.tag)) err(f, `tag ${m.tag}`);
    if (![1, 2, 3].includes(m.difficulty)) err(f, 'difficulty must be 1, 2 or 3');
    if (!m.name || m.name.length > 28) err(f, 'name length');
    list(f, m.locations, { max: 28, min: 20 });
    places.push(...m.locations);
  }
  if (sets.length < 10) err(`spy/content/${lang}`, 'at least 10 sets');
  list(`spy/content/${lang}, all sets`, places, { max: 28 });

  // Alias
  const words = ['easy', 'normal', 'hard'].flatMap((l) => lines(`tlumach/content/${lang}/words-${l}.txt`));
  list(`tlumach/content/${lang}`, words, { max: 24, min: 9500 });
  list(`tlumach/content/${lang}/teams.ts`, (await import(new URL(`tlumach/content/${lang}/teams.ts`, games))).TEAMS, { max: team, min: 30 });

  // Odd Artist Out, Broken Telephone
  const themes = JSON.parse(text(`artist/content/${lang}/themes.json`));
  const all = Array.isArray(themes) ? themes : themes.themes;
  for (const t of all) {
    const items = Object.values(t).find((v) => Array.isArray(v));
    if (!/^[a-z-]{1,24}$/.test(t.id)) err(`artist/content/${lang}`, `id ${t.id}`);
    list(`artist/content/${lang} ${t.id}`, items, { max: 20, min: 40 });
  }
  const tasks = JSON.parse(text(`telephone/content/${lang}/tasks.json`));
  for (const [k, v] of Object.entries(tasks)) if (Array.isArray(v) && typeof v[0] === 'string') list(`telephone/content/${lang} ${k}`, v, { max: 60, min: 150 });

  // Just One, Codenames, 17%
  list(`justone/content/${lang}`, lines(`justone/content/${lang}/words.txt`), { max: 16, min: 600 });
  list(`codenames/content/${lang}`, lines(`codenames/content/${lang}/words.txt`), { max: 12, min: 400 });
  if (!existsSync(new URL(`balderdash/content/${lang}/words.txt`, games))) err(`balderdash/content/${lang}`, 'no words');
  else list(`balderdash/content/${lang}`, lines(`balderdash/content/${lang}/words.txt`), { max: 160, min: 150 });

  // Bunker
  for (const f of ['base.json', 'adult.json']) {
    const deck = JSON.parse(text(`bunker/content/${lang}/${f}`));
    for (const [cat, v] of Object.entries(deck)) {
      if (!Array.isArray(v)) continue;
      const said = v.map((c) => (typeof c === 'string' ? c : (c.m ?? c.text ?? c.name ?? c.title ?? ''))).filter(Boolean);
      const seen = new Set();
      for (const s of said) {
        for (const what of wrong(s)) if (what !== 'war') err(`bunker/${lang}/${f} ${cat}`, `${what}: „${s}“`);
        if (seen.has(low(s))) err(`bunker/${lang}/${f} ${cat}`, `twice: „${s}“`);
        seen.add(low(s));
      }
    }
  }
}
