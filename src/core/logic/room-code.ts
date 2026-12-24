/**
 * Room codes (docs/concepts/07-online.md §4.1): five characters such as A7K3M, read aloud across a
 * table and typed on any keyboard. The letters are the ones drawn alike in Latin and Cyrillic, so what
 * is seen can be pressed on a Ukrainian or an English layout; everything typed is turned into the one
 * spelling (Latin capitals). Codes of versions before 1.6.1 were twelve digits and still open a room.
 *
 * Pure and small: the boot path, vite.config.ts and the online screens share it.
 */
export const CODE_LENGTH = 5;
const OLD_LENGTH = 12;

const LETTERS = 'ABCEKMPTX';
const SYMBOLS = `${LETTERS}0123456789`;

/**
 * A letter, so that a new code is never taken for the start of an old one, and never three letters in a
 * row, so that it spells no word in either alphabet. That leaves 1.8 million of them.
 */
const NEW_CODE = /^(?=.*[A-Z])(?!.*[A-Z]{3})[ABCEKMPTX0-9]{5}$/;
const OLD_CODE = /^[0-9]{12}$/; // not \d with the u flag or a locale: ASCII digits only

/**
 * What else is pressed for a symbol: its Cyrillic twin, the letter it sounds like when the code is
 * dictated («бе» and «ве» are both B), and the letters that pass for a digit. H is the German «ха».
 */
const SAME: Record<string, string> = {
  A: 'А',
  B: 'ВБV',
  C: 'СЦS',
  E: 'ЕЄ',
  K: 'К',
  M: 'М',
  P: 'РПR',
  T: 'Т',
  X: 'ХH',
  '0': 'OО',
  '1': 'IІЇL',
  '3': 'ЗZ',
};
const CANON = new Map<string, string>([...SYMBOLS].map((c) => [c, c]));
for (const [to, from] of Object.entries(SAME)) for (const c of from) CANON.set(c, to);

/** A code in its one spelling, new or old. */
export function isRoomCode(s: string): boolean {
  return NEW_CODE.test(s) || OLD_CODE.test(s);
}

export function newCode(): string {
  const buf = new Uint8Array(32);
  const limit = 256 - (256 % SYMBOLS.length); // rejection sampling: no symbol is likelier than another
  for (;;) {
    let s = '';
    crypto.getRandomValues(buf);
    for (const b of buf) if (b < limit && s.length < CODE_LENGTH) s += SYMBOLS[b % SYMBOLS.length];
    if (NEW_CODE.test(s)) return s;
  }
}

function canon(text: string): string {
  let s = '';
  for (const c of text.toUpperCase()) s += CANON.get(c) ?? '';
  return s;
}

/** What stands in the code field after `text` was typed there: known symbols only, never too many. */
export function typedCode(text: string): string {
  const s = canon(text.slice(0, 200));
  return s.slice(0, /[A-Z]/.test(s.slice(0, CODE_LENGTH)) ? CODE_LENGTH : OLD_LENGTH);
}

/** The code in typed or pasted text: a whole invitation, a room link, or just the code. Null without one. */
export function readCode(text: string): string | null {
  if (text.length > 400) return null;
  const link = /#r=([0-9A-Za-z]{5,12})(?![0-9A-Za-z])/.exec(text)?.[1]?.toUpperCase();
  if (link && isRoomCode(link)) return link;
  // Inside other words only a code spelled as the app spells it counts («Код кімнати: A7K3M»).
  const words = text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const said = words.length > 1 && words.find((w) => NEW_CODE.test(w));
  if (said) return said;
  const digits = text.replace(/[^0-9]/g, '');
  if (OLD_CODE.test(digits)) return digits;
  const typed = canon(text);
  return typed.length === words.join('').length && isRoomCode(typed) ? typed : null;
}

/** As shown: a new code as it is, an old one in groups of four (partial input too). */
export function formatCode(code: string): string {
  return code.length > CODE_LENGTH ? (code.match(/.{1,4}/g) ?? []).join('-') : code;
}
