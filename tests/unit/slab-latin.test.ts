/** Long words in Latin letters on a role card (src/core/ui/slab.ts): German has many. */
import { describe, expect, it } from 'vitest';
import { layout } from '../../src/core/ui/slab';
import { CUT } from '../../src/core/ui/type';

describe('a German compound that is too long for the card', () => {
  // 0.54 of the size for a letter in tests: `n` letters and a hyphen fit.
  const broken = (word: string, n: number) => layout(word, 100, (n + 1) * 54).map((l) => l.replace(CUT, '-')).join('|');
  it.each([
    ['Weihnachtsmarkt', 12, 'Weihnachts-|markt'],
    ['Meerschweinchen', 12, 'Meerschwein-|chen'],
    ['Rumpelstilzchen', 12, 'Rumpelstilz-|chen'],
    ['Schornsteinfeger', 12, 'Schornstein-|feger'],
    ['Kindergeburtstag', 12, 'Kinderge-|burtstag'],
    ['Kartoffelpuffer', 11, 'Kartoffel-|puffer'],
    ['Steuererklärung', 12, 'Steuererklä-|rung'],
  ])('%s', (word, n, lines) => expect(broken(word, n)).toBe(lines));
});
