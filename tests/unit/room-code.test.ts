/** Room codes: what is generated, what may be typed or pasted, and codes of versions before 1.6.1. */
import { describe, expect, it } from 'vitest';
import { CODE_LENGTH, CODE_MAX, formatCode, isRoomCode, newCode, readCode, typedCode } from '../../src/core/logic/room-code';

const OLD = '482109375512';

describe('newCode', () => {
  it('makes five symbols with a letter among them and never three letters in a row', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 5000; i++) {
      const c = newCode();
      expect(c).toMatch(/^[ABCEKMPTX2345679]{5}$/);
      expect(c).toMatch(/[A-Z]/);
      expect(c).not.toMatch(/[A-Z]{3}/);
      expect(isRoomCode(c)).toBe(true);
      expect(readCode(c)).toBe(c);
      seen.add(c);
    }
    expect(seen.size).toBeGreaterThan(4950);
  });

  it('uses every symbol about equally', () => {
    const count = new Map<string, number>();
    for (let i = 0; i < 4000; i++) for (const c of newCode()) if (/\d/.test(c)) count.set(c, (count.get(c) ?? 0) + 1);
    const n = [...count.values()];
    expect(n).toHaveLength(7);
    expect(Math.max(...n) / Math.min(...n)).toBeLessThan(1.4);
  });

  it('has nothing in it that passes for something else, and grows when asked to', () => {
    for (let n = CODE_LENGTH; n <= CODE_MAX; n++)
      for (let i = 0; i < 300; i++) {
        const c = newCode(n);
        expect(c).toHaveLength(n);
        expect(c).not.toMatch(/[0O1IL8QDSZ]/);
        expect([isRoomCode(c), readCode(c), typedCode(c), formatCode(c), readCode(`Код: ${c}`)]).toEqual([true, c, c, c, c]);
      }
  });
});

describe('what is typed', () => {
  it('takes the same code from a Latin and a Ukrainian keyboard, in either case', () => {
    for (const s of ['AB3KX', 'ab3kx', 'АВ3КХ' /* Cyrillic */, 'ав3кх', 'AБ3КХ', ' a b-3 k x ']) expect(readCode(s), s).toBe('AB3KX');
    expect(readCode('CЕ7МТ')).toBe('CE7MT');
  });

  it('forgives letters heard instead of seen and letters that look like digits', () => {
    expect(readCode('ПЦ7VТ')).toBe('PC7BT');
    expect(readCode('RS7HT')).toBe('PC7XT');
    expect(readCode('AO7I3')).toBe('A0713');
    expect(readCode('АО7ІЗ')).toBe('A0713');
  });

  it('keeps the field to known symbols and to the length of a code', () => {
    expect(typedCode('')).toBe('');
    expect(typedCode('a?!ж')).toBe('A');
    expect(typedCode('A7K3M99999')).toBe('A7K3M999');
    expect(typedCode('4821')).toBe('4821');
    expect(typedCode('4821-0937-5512-77')).toBe(OLD);
    expect(typedCode('A'.repeat(1_000_000))).toBe('AAAAAAAA');
  });

  it('is not a code before it is whole', () => {
    for (const s of ['', 'A7K3', '48210', '4821-0937-551', 'A7K3M99999', 'QWDFG', 'секта', '*****']) expect(readCode(s), s).toBeNull();
  });
});

describe('what is pasted', () => {
  it('finds the code in an invitation, before its link and without it', () => {
    expect(readCode('Код кімнати «Шпигуна»: A7K3M\nhttps://games.example/shpyhun/#r=A7K3M&g=spy')).toBe('A7K3M');
    expect(readCode('Код кімнати «Мафії»: A7K3M')).toBe('A7K3M');
    expect(readCode('https://games.example/shpyhun/#r=C0K21&g=spy')).toBe('C0K21');
    expect(readCode('заходь, A7K3M!')).toBe('A7K3M');
  });

  it('does not make a code out of ordinary words', () => {
    for (const s of ['Привіт, заходь до нас', 'Мета така сама', 'код кімнати', 'A'.repeat(500)]) expect(readCode(s), s).toBeNull();
  });
});

describe('codes of versions before 1.6.1', () => {
  it('still open a room, typed, pasted and in a link', () => {
    for (const s of [OLD, '4821-0937-5512', 'Код: 4821 0937 5512', `https://games.example/#r=${OLD}&g=spy`]) expect(readCode(s), s).toBe(OLD);
    for (const s of ['4821-0937-55120', '1'.repeat(300), '٤٨٢١٠٩٣٧٥٥١٢']) expect(readCode(s), s).toBeNull();
  });

  it('are shown in groups of four, new ones as they are', () => {
    expect(formatCode(OLD)).toBe('4821-0937-5512');
    expect(formatCode('4821093')).toBe('4821-093');
    expect(formatCode('4821')).toBe('4821');
    expect(formatCode('A7K3M')).toBe('A7K3M');
  });
});
