/** The German texts that are being reviewed (docs/concepts/24-german.md): complete, and their variants fit them. */
import { describe, expect, it } from 'vitest';
import { bluff as bluffDe } from '../../src/core/bluff/i18n/de';
import { bluff as bluffUk } from '../../src/core/bluff/i18n/uk';
import { core as coreDe } from '../../src/core/i18n/de';
import { core as coreUk } from '../../src/core/i18n/uk';

type Leaf = string | { one: string; other: string };
const games = (lang: string, all: Record<string, Record<string, object>>) => Object.fromEntries(Object.entries(all).map(([p, m]) => [/games\/(\w+)\//.exec(p)![1]!, m[/games\/(\w+)\//.exec(p)![1]!]!]).filter(([g]) => g !== 'fibs' || lang === 'fibs'));
const uk = games('uk', import.meta.glob('../../src/games/*/i18n/uk/index.ts', { eager: true }));
const de = games('de', import.meta.glob('../../src/games/*/i18n/de/index.ts', { eager: true }));
const variants = import.meta.glob<Record<string, { alt: Leaf[] }>>('../../review/variants/*.json', { eager: true, import: 'default' });

function leaves(x: unknown, path: string, out = new Map<string, Leaf>()): Map<string, Leaf> {
  if (typeof x === 'string' || typeof (x as { one?: unknown }).one === 'string') out.set(path, x as Leaf);
  else for (const [k, v] of Object.entries(x as object)) leaves(v, path ? `${path}.${k}` : k, out);
  return out;
}
const ours = leaves({ core: coreDe, bluff: bluffDe, ...de }, '');
const theirs = leaves({ core: coreUk, bluff: bluffUk, ...uk }, '');
const all = (t: Leaf): string => (typeof t === 'string' ? t : Object.values(t).join(' '));
const params = (t: Leaf): string => [...new Set(all(t).match(/\{\w+\}/g) ?? [])].sort().join(' ');

describe('the German texts', () => {
  it('has every message and no other', () => {
    expect([...theirs.keys()].filter((k) => !ours.has(k))).toEqual([]);
    expect([...ours.keys()].filter((k) => !theirs.has(k))).toEqual([]);
  });
  it('keeps the placeholders', () => {
    expect([...ours].filter(([k, v]) => params(v) !== params(theirs.get(k)!)).map(([k, v]) => `${k}: ${params(v)} / ${params(theirs.get(k)!)}`)).toEqual([]);
  });
  it('is written the German way', () => {
    // The one Ukrainian word is the button that leads back to it.
    expect([...ours].filter(([, v]) => /[Ѐ-ӿ«»"—]|\s{2}/.test(all(v))).map(([k]) => k)).toEqual(['core.news.toUkrainian']);
  });
  it('has variants that fit in the place of the text', () => {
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
