/**
 * The first page of the app brings only the words that it needs (src/i18n/catalog.ts); a game's own come
 * with its screens. Nothing that runs before them may ask for a word that is not there yet.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { uk } from '../../src/i18n/catalog';

const src = fileURLToPath(new URL('../../src/', import.meta.url));
const file = (p: string) => ['', '.ts', '.tsx', '/index.ts', '/index.tsx'].map((e) => p + e).find((f) => existsSync(f) && statSync(f).isFile());

/** Everything that comes with these modules: they and whatever they import, `import()` left out. */
function graph(...entries: string[]): Map<string, string> {
  const seen = new Map<string, string>();
  const queue = entries.map((f) => join(src, f));
  for (let f = queue.pop(); f; f = queue.pop()) {
    if (seen.has(f)) continue;
    const code = readFileSync(f, 'utf8');
    seen.set(f, code);
    for (const m of code.matchAll(/^\s*(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s+)?'(\.[^']+)'/gm)) {
      const to = file(resolve(dirname(f), m[1]!));
      if (to && /\.tsx?$/.test(to)) queue.push(to);
    }
  }
  return seen;
}
const nameOf = (f: string) => relative(src, f).replaceAll('\\', '/');
const games = readdirSync(join(src, 'games'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
const first = graph('main.tsx');
/** The saved states of the games: they come one by one after the start, or before the menu when a game was left unfinished. */
const states = graph(...games.map((g) => `games/${g}/state/index.ts`));
const has = (key: string) => key.split('.').reduce<unknown>((o, k) => (typeof o === 'object' && o !== null ? (o as Record<string, unknown>)[k] : undefined), uk) !== undefined;
const asked = (modules: Map<string, string>) =>
  [...modules].filter(([f]) => !/i18n/.test(f)).flatMap(([f, code]) => [...code.matchAll(new RegExp(`['"\`]((?:${games.join('|')})\\.[a-zA-Z][\\w.]*)(\\$\\{)?`, 'g'))].map((m) => ({ f: nameOf(f), key: m[1]!, open: !!m[2] })));

describe('the first script', () => {
  const names = [...first.keys()].map(nameOf);
  it('is the menu: of a game only its name, its picture and its colour', () => {
    expect(names).toContain('core/screens/Menu.tsx');
    expect(names).toContain('games/mafia/index.tsx');
    expect(names.filter((f) => /^games\/\w+\/(screens\/index|state|logic|online|content)\b|^core\/net\/|^core\/screens\/(Settings|Games)|^core\/logic\/find/.test(f))).toEqual([]);
    expect(names.filter((f) => /^games\/\w+\/i18n\/(index|uk\/index)\.ts$/.test(f))).toEqual([]);
  });
  it('asks only for words that are there from the start', () => {
    expect(asked(first).length).toBeGreaterThanOrEqual(games.length * 2);
    expect(asked(first).filter((a) => a.open || !has(a.key))).toEqual([]);
  });
});

describe('the saved state of a game', () => {
  it('comes without its screens and its rooms', () => {
    const names = [...states.keys()].map(nameOf);
    expect(names).toContain('games/mafia/state/store.ts');
    expect(names.filter((f) => /^games\/\w+\/(screens\/index|online\/)|^core\/net\/(node|session|store)/.test(f))).toEqual([]);
  });
  it('asks only for words that are there from the start', () => {
    expect(asked(states).length).toBeGreaterThan(20);
    expect(asked(states).filter((a) => a.open || !has(a.key))).toEqual([]);
  });
});
