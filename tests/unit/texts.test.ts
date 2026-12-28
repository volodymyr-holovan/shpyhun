/**
 * The first page of the app brings only the words that it needs (src/i18n/catalog.ts); a game's own come
 * with its screens. Nothing that runs before them may ask for a word that is not there yet.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { uk } from '../../src/i18n/catalog';

const src = fileURLToPath(new URL('../../src/', import.meta.url));
const file = (p: string) => ['', '.ts', '.tsx', '/index.ts', '/index.tsx'].map((e) => p + e).find((f) => existsSync(f) && statSync(f).isFile());

/** The modules of the first script: main.tsx and whatever it imports, `import()` left out. */
function firstScript(): Map<string, string> {
  const seen = new Map<string, string>();
  const queue = [join(src, 'main.tsx')];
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
const modules = firstScript();
const names = [...modules.keys()].map((f) => relative(src, f).replaceAll('\\', '/'));
const has = (key: string) => key.split('.').reduce<unknown>((o, k) => (typeof o === 'object' && o !== null ? (o as Record<string, unknown>)[k] : undefined), uk) !== undefined;

describe('the first script', () => {
  it('is the menu, the games’ state and nothing of their screens or rooms', () => {
    expect(names).toContain('core/screens/Menu.tsx');
    expect(names).toContain('games/mafia/state/store.ts');
    expect(names.filter((f) => /^games\/\w+\/(screens\/index|online\/)|^core\/net\/(node|session|store)/.test(f))).toEqual([]);
    expect(names.filter((f) => /^games\/\w+\/i18n\/(index|uk\/index)\.ts$/.test(f))).toEqual([]);
  });
  it('asks only for words that are there from the start', () => {
    const asked = [...modules].filter(([f]) => !/i18n/.test(f)).flatMap(([f, code]) => [...code.matchAll(/['"`]((?:spy|mafia|bunker|tlumach|artist)\.[a-zA-Z][\w.]*)(\$\{)?/g)].map((m) => ({ f: relative(src, f), key: m[1]!, open: !!m[2] })));
    expect(asked.length).toBeGreaterThan(30);
    expect(asked.filter((a) => a.open || !has(a.key))).toEqual([]);
  });
});
