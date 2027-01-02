/** The texts of the other languages: complete, with the same placeholders, and written the way of each (docs/concepts/24-german.md, 26-english.md). */
import { describe, expect, it } from 'vitest';
import { bluff as bluffDe } from '../../src/core/bluff/i18n/de';
import { bluff as bluffEn } from '../../src/core/bluff/i18n/en';
import { bluff as bluffUk } from '../../src/core/bluff/i18n/uk';
import { core as coreDe } from '../../src/core/i18n/de';
import { core as coreEn } from '../../src/core/i18n/en';
import { core as coreUk } from '../../src/core/i18n/uk';

type Leaf = string | { one: string; other: string };
/** By game; «Брехалище» is Ukrainian only. */
const games = (all: Record<string, Record<string, object>>) => Object.fromEntries(Object.entries(all).map(([p, m]) => [/games\/(\w+)\//.exec(p)![1]!, m[/games\/(\w+)\//.exec(p)![1]!]!]).filter(([g]) => g !== 'fibs'));
const uk = games(import.meta.glob('../../src/games/*/i18n/uk/index.ts', { eager: true }));
const de = games(import.meta.glob('../../src/games/*/i18n/de/index.ts', { eager: true }));
const en = games(import.meta.glob('../../src/games/*/i18n/en/index.ts', { eager: true }));
const variants = import.meta.glob<Record<string, { alt: Leaf[] }>>('../../review/variants/*.json', { eager: true, import: 'default' });

function leaves(x: unknown, path: string, out = new Map<string, Leaf>()): Map<string, Leaf> {
  if (typeof x === 'string' || typeof (x as { one?: unknown }).one === 'string') out.set(path, x as Leaf);
  else for (const [k, v] of Object.entries(x as object)) leaves(v, path ? `${path}.${k}` : k, out);
  return out;
}
const theirs = leaves({ core: coreUk, bluff: bluffUk, ...uk }, '');
const all = (t: Leaf): string => (typeof t === 'string' ? t : Object.values(t).join(' '));
const params = (t: Leaf): string => [...new Set(all(t).match(/\{\w+\}/g) ?? [])].sort().join(' ');

const LANGUAGES = [
  { name: 'German', ours: leaves({ core: coreDe, bluff: bluffDe, ...de }, ''), foreign: /[Ѐ-ӿ«»"—]|\s{2}/ },
  // No dash as a comma either (docs/concepts/26-english.md §2).
  { name: 'English', ours: leaves({ core: coreEn, bluff: bluffEn, ...en }, ''), foreign: /[Ѐ-ӿ«»„"'—]|\s{2}| [-–] / },
];

describe.each(LANGUAGES)('the $name texts', ({ name, ours, foreign }) => {
  it('have every message and no other', () => {
    expect([...theirs.keys()].filter((k) => !ours.has(k))).toEqual([]);
    expect([...ours.keys()].filter((k) => !theirs.has(k))).toEqual([]);
  });
  it('keep the placeholders', () => {
    expect([...ours].filter(([k, v]) => params(v) !== params(theirs.get(k)!)).map(([k, v]) => `${k}: ${params(v)} / ${params(theirs.get(k)!)}`)).toEqual([]);
  });
  it('are written the way of the language', () => {
    // The one Ukrainian word is the button that leads back to it.
    expect([...ours].filter(([, v]) => foreign.test(all(v))).map(([k]) => k)).toEqual(['core.news.toUkrainian']);
  });
  it.runIf(name === 'German')('have variants that fit in the place of the text', () => {
    const bad: string[] = [];
    for (const file of Object.values(variants))
      for (const [k, v] of Object.entries(file)) {
        const now = ours.get(k);
        if (!now) {
          if (!k.includes('#')) bad.push(`${k}: no such message`);
          continue;
        }
        for (const a of v.alt) if (typeof a !== typeof now || params(a) !== params(now) || all(a) === all(now)) bad.push(`${k}: ${JSON.stringify(a)}`);
      }
    expect(bad).toEqual([]);
  });
});
