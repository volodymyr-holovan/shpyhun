/**
 * Role-card "slab" layout: one type size and one line count for every card of a deal.
 *
 * The size comes from the widest word of the whole public location list, not from the
 * dealt location, and the line count from the longest layout in that list. So every
 * card in a deal, the spy's included, has the same size and the same number of lines,
 * and the size itself tells the spy nothing about the answer.
 *
 * Measured with canvas after the display font has loaded (no container queries).
 */

export const SLAB_FAMILY = '"Alegreya Sans"';
const WEIGHT = 900;
const REF = 100; // reference px size for measuring
/** Measured widths run a little wide of the rendered text (negative tracking); keep a safety margin. */
const SAFETY = 0.97;
const FLOOR = 34;
const HARD_FLOOR = 26;
const MAX_LINES = 3;

let ctx: CanvasRenderingContext2D | null | undefined;
const cache = new Map<string, number>();

function canvas(): CanvasRenderingContext2D | null {
  if (ctx === undefined) ctx = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
  return ctx;
}

/** Width of `s` at 1px font size. */
export function unitWidth(s: string): number {
  const k = s.endsWith(CUT) ? s.slice(0, -1) + '-' : s;
  const hit = cache.get(k);
  if (hit !== undefined) return hit;
  const c = canvas();
  let w: number;
  if (c) {
    c.font = `${WEIGHT} ${REF}px ${SLAB_FAMILY}`;
    w = c.measureText(k).width / REF;
  } else w = k.length * 0.54; // non-DOM fallback (tests)
  if (cache.size > 5000) cache.clear();
  cache.set(k, w);
  return w;
}

export function fontReady(): boolean {
  try {
    return document.fonts ? document.fonts.check(`${WEIGHT} 80px ${SLAB_FAMILY}`, 'Шпигун') : true;
  } catch {
    return true;
  }
}

/**
 * The first word in a face makes the browser open its file and shape letters from nothing, which costs an
 * old phone as much as the rest of a screen. Done once ahead, while nobody waits, it is not paid at the
 * tap that opens the setup or deals the cards. The same goes for a face that is not fetched yet: the text
 * would first stand in another one and then jump.
 */
export async function warmFonts(): Promise<void> {
  if (!document.fonts) return;
  const sample = 'Гравець 12 «їжак’» — Abc';
  for (const weight of [500, 800, 900]) {
    await document.fonts.load(`${weight} 20px ${SLAB_FAMILY}`, sample).catch(() => undefined);
    const c = canvas();
    if (!c) return;
    c.font = `${weight} 20px ${SLAB_FAMILY}`;
    c.measureText(sample);
  }
  unitWidth('Шпигун');
}

export function loadFont(): Promise<unknown> {
  if (!document.fonts) return Promise.resolve();
  return document.fonts.load(`${WEIGHT} 80px ${SLAB_FAMILY}`, 'Шпигун').catch(() => undefined);
}

/** Split into breakable tokens: at spaces, and after real hyphens ("Кам’янець-" / "Подільський"). */
export function tokens(text: string): string[] {
  const out: string[] = [];
  for (const word of text.trim().split(/\s+/)) {
    if (!word) continue;
    // No regex lookbehind: Safari 15 does not support it.
    let cur = '';
    const chars = Array.from(word);
    chars.forEach((ch, i) => {
      cur += ch;
      if (ch === '-' && i > 0 && i < chars.length - 1 && chars[i + 1] !== '-') {
        out.push(cur);
        cur = '';
      }
    });
    if (cur) out.push(cur);
  }
  return out;
}

/** Internal marker on a piece of a word that continues on the next line (shown with a CSS hyphen). */
const CUT = String.fromCharCode(1);
const join = (a: string, b: string) => (a.endsWith('-') || a.endsWith(CUT) ? a + b : `${a} ${b}`);
/** Words longer than this may be split across lines (with a hyphen) instead of shrinking every card (a broken word reads worse than a smaller one, so only monsters are broken). */
const LONG_WORD = 14;

const VOWELS = 'аеєиіїоуюяАЕЄИІЇОУЮЯaeiouyAEIOUY';
const NO_START = "ьЬйЙ’'ʼ-";

/** A decent place to hyphenate between chars[k-1] and chars[k] (rough Ukrainian syllable rule). */
function goodBreak(chars: string[], k: number): boolean {
  const a = chars[k - 1]!;
  const b = chars[k]!;
  if (NO_START.includes(b)) return false;
  const av = VOWELS.includes(a);
  const bv = VOWELS.includes(b);
  if (av) return true; // ...о-ли...
  if (a === 'ь' || a === 'Ь') return !bv; // ...сь-кий
  return !bv; // ...лиж-ний: between two consonants
}

/**
 * Split a word that cannot fit on one line: at the last decent syllable break that fits,
 * keeping at least three letters on each side; the piece gets a drawn hyphen.
 */
function chop(token: string, size: number, measure: number): string[] {
  const chars = Array.from(token);
  if (chars.length < 6) return [token];
  let fit = 0;
  for (let k = 1; k <= chars.length; k++) {
    if (unitWidth(chars.slice(0, k).join('') + CUT) * size > measure) break;
    fit = k;
  }
  const maxK = Math.min(fit, chars.length - 3);
  if (maxK < 3) return [token];
  let at = maxK;
  for (let k = maxK; k >= 3; k--) {
    if (goodBreak(chars, k)) {
      at = k;
      break;
    }
  }
  const head = chars.slice(0, at).join('') + CUT;
  const tail = chars.slice(at).join('');
  return [head, ...(unitWidth(tail) * size > measure ? chop(tail, size, measure) : [tail])];
}

/**
 * Lines for one text at one size. Short texts put one word per line (the slab look:
 * word, then an ink rule); longer ones are packed greedily.
 */
export function layout(text: string, size: number, measure: number): string[] {
  let toks = tokens(text);
  toks = toks.flatMap((t) => (unitWidth(t) * size > measure ? chop(t, size, measure) : [t]));
  if (toks.length <= MAX_LINES) return toks.length ? toks : [''];
  const lines: string[] = [];
  let cur = '';
  for (const t of toks) {
    const next = cur ? join(cur, t) : t;
    if (cur && unitWidth(next) * size > measure) {
      lines.push(cur);
      cur = t;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

export interface SlabSpec {
  size: number;
  lines: number;
}

/**
 * One size + line count for a whole deal.
 * base = min(92, 0.24 * measure); size = min(base, measure / widest word); floor 34 (26 for monsters).
 */
export function slabSpec(texts: readonly string[], measure: number, extra: readonly string[] = []): SlabSpec {
  const all = [...texts, ...extra];
  const base = Math.min(92, Math.round(0.24 * measure));
  let widest = 0;
  for (const t of all) {
    for (const tok of tokens(t)) {
      // A user string longer than 18 characters with no space is allowed to break anywhere,
      // so it does not shrink everyone else's card.
      if (Array.from(tok).length > LONG_WORD) continue;
      widest = Math.max(widest, unitWidth(tok));
    }
  }
  let size = widest > 0 ? Math.min(base, Math.floor((measure * SAFETY) / widest)) : base;
  size = Math.max(size, FLOOR);
  const count = (s: number) => all.reduce((m, t) => Math.max(m, layout(t, s, measure * SAFETY).length), 2);
  let lines = count(size);
  while (lines > MAX_LINES && size > HARD_FLOOR) {
    size -= 2;
    lines = count(size);
  }
  return { size, lines: Math.max(2, lines) };
}

export interface SlabLine {
  text: string;
  /** The word continues on the next line: draw a hyphen, join without a space. */
  cut: boolean;
}

/** Lines of `text` padded with empty lines up to the deal's line count. */
export function slabLines(text: string, spec: SlabSpec, measure: number): SlabLine[] {
  const lines = layout(text, spec.size, measure * SAFETY).map((l) => ({ text: l.split(CUT).join(''), cut: l.endsWith(CUT) }));
  while (lines.length < spec.lines) lines.push({ text: '', cut: false });
  return lines;
}
