/**
 * Room codes (docs/concepts/07-online.md §4.1): 12 digits shown as 4821-0937-5512, typed with a
 * numeric keyboard (Ukrainian keyboards produce Cyrillic look-alikes of Latin letters).
 */
export const CODE_DIGITS = 12;

export function newCode(): string {
  let s = '';
  const buf = new Uint8Array(32);
  while (s.length < CODE_DIGITS) {
    crypto.getRandomValues(buf);
    // Rejection sampling: 250 is the largest multiple of 10 below 256.
    for (const b of buf) if (b < 250 && s.length < CODE_DIGITS) s += String(b % 10);
  }
  return s;
}

/** Digits from typed or pasted text («Код: 4821 0937 5512»); null unless exactly 12. */
export function normaliseCode(input: string): string | null {
  if (input.length > 200) return null;
  const digits = input.replace(/[^0-9]/g, '');
  return digits.length === CODE_DIGITS ? digits : null;
}

export function formatCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8, 12)}`;
}
