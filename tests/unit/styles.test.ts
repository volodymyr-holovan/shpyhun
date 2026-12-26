/**
 * The styles of every game end up on the page together (core/ui/lazy-game.tsx loads them all), so a rule
 * of one game must not reach another: every selector has to name something that is only this game's own.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GAMES } from '../../src/games/registry';

const root = new URL('../../src/', import.meta.url);
const files = (dir: string): string[] => readdirSync(new URL(dir, root), { recursive: true }).map(String).filter((f) => f.endsWith('.css')).map((f) => `${dir}/${f.replaceAll('\\', '/')}`);

/** The selectors of a style sheet, one by one; what stands inside `@keyframes` and `@font-face` is not a selector. */
function selectors(css: string): string[] {
  const out: string[] = [];
  const text = css.replace(/\/\*[^]*?\*\//g, '');
  const open: string[] = [];
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '{') {
      const head = text.slice(from, i).trim();
      if (!head.startsWith('@') && !open.some((h) => h.startsWith('@keyframes'))) {
        // Commas inside :is(…) and :not(…) do not divide.
        let depth = 0;
        let at = 0;
        for (let k = 0; k <= head.length; k++) {
          if (head[k] === '(') depth++;
          else if (head[k] === ')') depth--;
          else if (k === head.length || (head[k] === ',' && depth === 0)) {
            out.push(head.slice(at, k).trim());
            at = k + 1;
          }
        }
      }
      open.push(head);
      from = i + 1;
    } else if (c === '}') {
      open.pop();
      from = i + 1;
    } else if (c === ';') from = i + 1;
  }
  return out;
}
const classes = (selector: string): string[] => [...selector.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]!);

const read = (list: string[]) => list.flatMap((f) => selectors(readFileSync(new URL(f, root), 'utf8')));
const core = new Set(read(files('core/styles')).flatMap(classes));
const sheets = new Map(GAMES.map((g) => [g.id as string, read(files(`games/${g.id}/styles`))]));

describe('motion', () => {
  const all = ['core/styles', ...GAMES.map((g) => `games/${g.id}/styles`)].flatMap(files).map((f) => [f, readFileSync(new URL(f, root), 'utf8').replace(/\/\*[^]*?\*\//g, '')] as const);
  // A font size, a width or a height that arrives late sends everything that measures into a loop.
  it.each(all)('%s animates nothing that a script measures', (_f, css) => {
    const values = [...css.matchAll(/transition(?:-property)?:\s*([^;}]+)/g)].map((m) => m[1]!.trim());
    for (const v of values) {
      if (v === 'none' || v === 'none !important') continue;
      for (const part of v.replace(/\([^)]*\)/g, '').split(',')) expect(part.trim().split(/\s+/)[0]).toMatch(/^(transform|opacity|color|background-color|box-shadow|width)$/);
    }
    // A duration without a property means every property.
    expect(css).not.toMatch(/transition-duration:/);
  });
});

describe('the styles of the games', () => {
  it.each([...sheets.keys()])('%s reaches only its own screens', (id) => {
    const others = new Set([...sheets].filter(([k]) => k !== id).flatMap(([, list]) => list.flatMap(classes)));
    // The core styles some parts of Spy’s library together with its own.
    const editor = (c: string) => id === 'spy' && /^(ed-(field|add|row)|paste|imp|exp|lib-builtin|pick-group)__/.test(c);
    const own = (c: string) => (!core.has(c) || editor(c)) && !others.has(c) && !/^(is|has)-/.test(c);
    // `:root.game-<id>`, `.screen--<id>…` and the like say whose they are, wherever else they are mentioned.
    const named = (c: string) => c === `game-${id}` || c === `game-tile--${id}` || c.startsWith(`screen--${id}`);
    expect(sheets.get(id)!.filter((s) => !s.includes(`[data-game='${id}']`) && !classes(s).some((c) => own(c) || named(c)))).toEqual([]);
  });
});
