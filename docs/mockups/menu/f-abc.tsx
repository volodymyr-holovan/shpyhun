/** «Абетка»: a primer. A letter to a page, an animal at it, and the names it begins. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Game } from './games';
import { Beast } from './beasts';
import { Tools, paint, short, type Menu } from './kit';

const uk = new Intl.Collator('uk', { ignorePunctuation: true });
/** «Alias» is looked for where its first letter is seen, so a Latin A and a Cyrillic one are one page. */
const TWINS = new Map([...'ABCEHIKMOPTX'].map((c, k) => [c, 'АВСЕНІКМОРТХ'[k]!]));
const letter = (g: Game) => { const c = g.name[0]!.toUpperCase(); return TWINS.get(c) ?? c; };
const rank = (c: string) => (/[А-ЯІЇЄҐ]/.test(c) ? 0 : /[A-Z]/.test(c) ? 1 : 2);

export function Abc({ games, open, find }: Menu) {
  const pages = new Map<string, Game[]>();
  for (const g of [...games].sort((a, b) => rank(letter(a)) - rank(letter(b)) || uk.compare(letter(a) + a.name.slice(1), letter(b) + b.name.slice(1)))) {
    const c = letter(g);
    pages.set(c, [...(pages.get(c) ?? []), g]);
  }
  const letters = [...pages.keys()];
  const [at, setAt] = useState(letters[0]!);
  const scroll = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  /** The letter under the finger stays lit while the page moves to it. */
  const held = useRef(0);
  useEffect(() => {
    const el = scroll.current!;
    const see = () => {
      if (Date.now() < held.current) return;
      // The line that is looked at goes down the screen as the pages go up: from the first letter to the last.
      const most = el.scrollHeight - el.clientHeight;
      const line = el.scrollTop + el.clientHeight * (most > 0 ? el.scrollTop / most : 0);
      const now = [...el.querySelectorAll<HTMLElement>('[data-l]')].reverse().find((s) => s.offsetTop <= line + 1);
      if (now) setAt(now.dataset.l!);
    };
    el.addEventListener('scroll', see, { passive: true });
    see();
    return () => el.removeEventListener('scroll', see);
  }, [games]);
  const go = (c: string, smooth?: boolean) => {
    const s = scroll.current!.querySelector<HTMLElement>(`[data-l="${c}"]`);
    held.current = Date.now() + (smooth ? 700 : 120);
    setAt(c);
    if (s) scroll.current!.scrollTo({ top: s.offsetTop, behavior: smooth ? 'smooth' : 'auto' });
  };
  const slide = (y: number) => {
    const r = strip.current!.getBoundingClientRect();
    go(letters[Math.max(0, Math.min(letters.length - 1, Math.floor(((y - r.top) / r.height) * letters.length)))]!);
  };
  return (
    <div class="abc">
      <div class="abc__scroll" ref={scroll}>
        {[...pages].map(([c, list]) => (
          <section key={c} data-l={c} style={{ ...paint(list[0]!), '--n': String(list.length) }}>
            <button type="button" class="abc__letter" aria-label={list[0]!.name} onClick={(e) => open(list[0]!, (e.currentTarget as Element).closest('section'))}>
              <span aria-hidden="true">{c}</span>
              <Beast id={list[0]!.beast} at="xMidYMax" />
            </button>
            <div class="abc__names">
              {list.map((g) => (
                <button type="button" key={g.id} style={paint(g)} onClick={(e) => open(g, e.currentTarget)}>
                  <b>{g.name}</b>
                  <small>{short(g)}</small>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
      <div class="abc__strip" ref={strip} onPointerDown={(e) => { (e.currentTarget as Element).setPointerCapture(e.pointerId); slide(e.clientY); }} onPointerMove={(e) => { if (e.buttons) slide(e.clientY); }}>
        {letters.map((c) => (
          <button type="button" key={c} class={c === at ? 'is-on' : ''} aria-label={`Літера ${c}`} onClick={() => go(c, true)}>{c}</button>
        ))}
      </div>
      <div class="bar-low"><button type="button" class="k-room">До кімнати</button><Tools find={find} /></div>
    </div>
  );
}
