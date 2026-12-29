/**
 * The type the app is set in: how wide a word will be, whether its face is there, and the first use of each
 * face while nobody waits. The start of the app needs no more than this; what is laid out with it is in slab.ts.
 */

const FAMILY = '"Alegreya Sans"';
const WEIGHT = 900;
const REF = 100; // reference px size for measuring

/** Marks a piece of a word that continues on the next line; it is drawn as a hyphen (slab.ts). */
export const CUT = String.fromCharCode(1);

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
    c.font = `${WEIGHT} ${REF}px ${FAMILY}`;
    w = c.measureText(k).width / REF;
  } else w = k.length * 0.54; // non-DOM fallback (tests)
  if (cache.size > 5000) cache.clear();
  cache.set(k, w);
  return w;
}

export function fontReady(): boolean {
  try {
    return document.fonts ? document.fonts.check(`${WEIGHT} 80px ${FAMILY}`, 'Шпигун') : true;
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
    await document.fonts.load(`${weight} 20px ${FAMILY}`, sample).catch(() => undefined);
    const c = canvas();
    if (!c) return;
    c.font = `${weight} 20px ${FAMILY}`;
    c.measureText(sample);
  }
  unitWidth('Шпигун');
}

export function loadFont(): Promise<unknown> {
  if (!document.fonts) return Promise.resolve();
  return document.fonts.load(`${WEIGHT} 80px ${FAMILY}`, 'Шпигун').catch(() => undefined);
}
