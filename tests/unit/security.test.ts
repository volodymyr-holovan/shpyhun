import { describe, expect, it } from 'vitest';
import { buildPool, reservedKey } from '../../src/games/spy/logic/pool';
import { LIMITS, parseImport } from '../../src/games/spy/logic/modules';

describe('spy-card impersonation guard', () => {
  it('drops locations that read like the spy card, including Latin look-alikes', () => {
    const pool = buildPool([{ id: 'x', locations: ['Ти шпигун', 'Ти шпигyн', 'TИ ШПИГУН', 'Шпигун', 'Банк'] }]);
    expect(pool.map((p) => p.text)).toEqual(['Банк']);
  });
  it('folds only look-alike letters', () => {
    expect(reservedKey('Ти шпигyн')).toBe(reservedKey('Ти шпигун'));
    expect(reservedKey('Шпигунська база')).not.toBe(reservedKey('Шпигун'));
  });
});

describe('import limits', () => {
  it('a file of nothing but headings is cut early, with a short message list', () => {
    const text = '#\n'.repeat(200_000);
    const t0 = performance.now();
    const r = parseImport(text);
    expect(performance.now() - t0).toBeLessThan(1500);
    expect(r.modules).toHaveLength(0);
    expect(r.errors.length).toBeLessThanOrEqual(12);
  });
  it('many small modules stop at the module limit and say so', () => {
    const text = Array.from({ length: 5000 }, (_, i) => `# M${i}\nA${i}\nB${i}`).join('\n');
    const r = parseImport(text);
    expect(r.modules.length).toBe(LIMITS.modules);
    expect(r.errors.length).toBeGreaterThan(0);
  });
});
