/**
 * Keeps the screens on which a text is seen (scripts/review-places.mjs drives it). Every phone is listened
 * to; a screen is kept when it shows something that has not been kept often enough yet.
 */
import type { Params } from '../src/core/i18n';
import { byId, slotOf, type Item } from './items';
import type { Phone } from './phone';
import type { Mark } from './places';

const OFTEN = 3;
const heard = new Map<Phone, Map<string, [string, Params | undefined]>>();
const times = new Map<string, number>();
const lines = new Map<string, Map<string, [Item, number]>>();

export function listen(p: Phone): void {
  const mine = new Map<string, [string, Params | undefined]>();
  heard.set(p, mine);
  p.hook!.review.said = (key, params, text) => void (text && mine.set(text, [key, params]));
}

/** The words of a game, and the parts of its lines. */
function words(game: string): Map<string, [Item, number]> {
  let m = lines.get(game);
  if (m) return m;
  lines.set(game, (m = new Map()));
  for (const i of byId.values())
    if (i.kind === 'content' && i.area === game) (i.de as string).split(/\s*[|=;]\s*/).forEach((part, n) => part.length > 1 && !m!.has(part) && m!.set(part, [i, n]));
  return m;
}

export interface Snap {
  c: string;
  h: string;
  m: Mark[];
}

/** Ukrainian names and words of the sweep's examples in German (scripts/review-samples.json); what is not there is noted. */
let samples: Record<string, string> = {};
export const unknown = new Set<string>();
export const useSamples = (s: Record<string, string>) => void (samples = s);
const CYRILLIC = /[\u0400-\u04ff]/;
/** The games of the demonstration menu for thirty games do not exist. */
const INVENTED = /Монополіст|Скарбничка/;
const RUN = /[\u0400-\u04ff](?:[\u0400-\u04ff’' -]*[\u0400-\u04ff])?/g;
const originals = import.meta.glob<Record<string, string>>('./originals/*.json', { eager: true, import: 'default' });
/** What a German line was made from, the other way round. */
const fromUk = new Map(Object.values(originals).flatMap((o) => Object.entries(o).map(([de, uk]) => [uk.toLowerCase(), de] as const)));
const chosen = new Map<string, string>();
/** Any other line of the same game, about as long. */
function like(text: string, game: string): string | null {
  const id = `${game} ${text}`;
  const had = chosen.get(id);
  if (had) return had;
  const used = new Set(chosen.values());
  const small = text[0] === text[0]!.toLowerCase();
  const pool = [...words(game).keys()].filter((w) => !used.has(w) && /^\p{L}/u.test(w));
  const best = pool.sort((a, b) => Math.abs(a.length - text.length) - Math.abs(b.length - text.length) || Number(small === (a[0] === a[0]!.toUpperCase())) - Number(small === (b[0] === b[0]!.toUpperCase())))[0];
  if (best) chosen.set(id, best);
  return best ?? null;
}
let game = '';
const phrases = () => Object.keys(samples).filter((k) => /[ ,]/.test(k)).sort((a, b) => b.length - a.length);
function german(text: string): string {
  if (!CYRILLIC.test(text)) return text;
  const whole = samples[text.trim()] ?? fromUk.get(text.trim().toLowerCase());
  if (whole !== undefined) return text.replace(text.trim(), () => whole);
  for (const f of phrases()) text = text.replaceAll(f, samples[f]!);
  return text
    .replace(RUN, (run) => {
      const own = samples[run] ?? fromUk.get(run.toLowerCase());
      if (own !== undefined) return own;
      const each = run.split(' ').map((w) => samples[w]);
      if (each.every((w) => w !== undefined)) return each.join(' ');
      unknown.add(text.trim());
      return like(run, game) ?? run;
    })
    .replace(/«([^«»]*)»/g, '„$1“');
}
const inGerman = (params: Params): Record<string, string | number> => Object.fromEntries(Object.entries(params).map(([k, v]) => [k, typeof v === 'string' ? german(v) : v])) as Record<string, string | number>;

export function snap(p: Phone, always = false): Snap | null {
  const doc = p.doc;
  const said = heard.get(p);
  if (!said || !p.hook || !doc.querySelector('main.screen')) return null;
  if (!always && doc.getAnimations().some((a) => a.playState === 'running' && (a.effect?.getTiming().iterations ?? 1) !== Infinity && !(a.effect as KeyframeEffect).target?.closest('svg'))) return null;
  game = p.hook.screen().split('/')[0]!;
  if (INVENTED.test(doc.body.textContent ?? '')) return null;
  const content = words(game);
  const marks: Mark[] = [];
  const names: string[] = [];
  const mark = (text: string): number | null => {
    const s = said.get(text);
    if (s) {
      marks.push(s[1] && Object.keys(s[1]).length ? [s[0], inGerman(s[1])] : [s[0]]);
      names.push(s[0]);
      return marks.length - 1;
    }
    // «Wir spielen mit {value}»: what stands before and after the value is a text of its own in the markup.
    for (const [whole, [key]] of said) {
      const side = whole.includes('{value}') ? whole.split('{value}').findIndex((x) => x.trim() && x.trim() === text.trim()) : -1;
      if (side < 0) continue;
      marks.push([key, { side }]);
      names.push(key);
      return marks.length - 1;
    }
    const w = content.get(german(text));
    if (!w) return null;
    const slot = slotOf(w[0]);
    marks.push([slot, w[1] ? { part: w[1] } : {}, w[0].de as string]);
    names.push(slot);
    return marks.length - 1;
  };

  const body = doc.body.cloneNode(true) as HTMLElement;
  // The two trees are walked side by side: what was typed or scrolled is no part of the markup.
  const real = [...doc.body.querySelectorAll<HTMLElement>('*')];
  const copy = [...body.querySelectorAll<HTMLElement>('*')];
  real.forEach((el, i) => {
    const c = copy[i]!;
    const t: string[] = [];
    for (const a of ['aria-label', 'placeholder', 'title']) {
      const v = el.getAttribute(a);
      const n = v && el.offsetParent !== null ? mark(v) : null;
      if (n !== null) t.push(`${a}:${n}`);
    }
    for (const a of c.getAttributeNames()) if (CYRILLIC.test(c.getAttribute(a)!)) c.setAttribute(a, german(c.getAttribute(a)!));
    if (t.length) c.setAttribute('data-t', t.join(','));
    if (el.scrollTop > 0) c.setAttribute('data-scroll', String(Math.round(el.scrollTop)));
    if (el.classList.contains('fit')) c.setAttribute('data-max', String(parseFloat(el.style.fontSize) || 40));
    if (/^(INPUT|TEXTAREA)$/.test(el.tagName)) {
      const v = (el as HTMLInputElement).value;
      if (el.tagName === 'INPUT') c.setAttribute('value', v);
      else c.textContent = v;
      if ((el as HTMLInputElement).checked) c.setAttribute('checked', '');
    }
  });
  const texts: Text[] = [];
  const walk = doc.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) texts.push(walk.currentNode as Text);
  for (const node of texts) {
    if (node.parentElement?.closest('script, noscript, style, textarea')) continue;
    const raw = node.data;
    const text = raw.trim();
    if (!/[\p{L}%]/u.test(text)) {
      node.after(doc.createComment('/'));
      continue;
    }
    let n = mark(raw) ?? mark(text);
    let part = node;
    if (n === null && text.length > 4) {
      // «Mara ist dran, 3 von 5»: a message stands in the middle of a line.
      const inside = [...said.keys()].filter((s) => s.trim().length > 3 && raw.includes(s)).sort((a, b) => b.length - a.length)[0];
      if (inside) {
        n = mark(inside);
        const at = raw.indexOf(inside);
        if (at > 0) part = node.splitText(at);
        if (part.data.length > inside.length) part.splitText(inside.length);
      }
    }
    // A message is written anew when the screen is drawn; only what is no message must be put into German here.
    if (n === null || marks[n]![0].startsWith('#')) part.data = german(part.data);
    if (n !== null) part.before(doc.createComment(`t${n}`));
    part.after(doc.createComment('/'));
  }
  // Worth keeping? Something here has been kept less often than it should.
  const fresh = names.some((k) => (times.get(k) ?? 0) < (k.startsWith('#') ? OFTEN : 1)) || names.filter((k) => (times.get(k) ?? 0) < OFTEN).length > 4;
  if (!fresh && !always) return null;
  for (const k of new Set(names)) times.set(k, (times.get(k) ?? 0) + 1);
  body.querySelectorAll('script, noscript, #here').forEach((x) => x.remove());
  // Whatever the examples have left in Ukrainian.
  for (let w = doc.createTreeWalker(body, NodeFilter.SHOW_TEXT); w.nextNode(); ) (w.currentNode as Text).data = german((w.currentNode as Text).data);
  for (const x of body.querySelectorAll('[value], [aria-label], [title], [alt]')) for (const a of x.getAttributeNames()) if (CYRILLIC.test(x.getAttribute(a)!)) x.setAttribute(a, german(x.getAttribute(a)!));
  return { c: doc.documentElement.className, h: body.innerHTML, m: marks };
}

/* ─────────────────────────── The explorer ─────────────────────────── */

const tapped = new Map<string, number>();
/** One tap on whatever has been tapped least; it opens every sheet and menu there is. */
export function explore(p: Phone, never: RegExp): void {
  const doc = p.doc;
  const win = p.win;
  const layers = doc.querySelectorAll('.layer');
  const root: ParentNode | null = layers[layers.length - 1] ?? doc.querySelector('main.screen');
  if (!root) return;
  for (const f of root.querySelectorAll<HTMLInputElement>('input:not([type=checkbox]):not([type=range]):not([type=file]), textarea'))
    if (!f.value && !f.disabled && f.offsetParent && f.id !== 'online-code') {
      f.value = ['Kaffeepause', 'Regenschirm', 'Gartenzwerg', 'Mondfahrt'][Math.floor(Math.random() * 4)]!;
      f.dispatchEvent(new win.InputEvent('input', { bubbles: true }));
    }
  const screen = p.hook!.screen();
  const all = [...root.querySelectorAll<HTMLElement>('button, a, summary, [role="radio"], input[type="checkbox"]')]
    .filter((b) => !(b as HTMLButtonElement).disabled && b.getAttribute('aria-disabled') !== 'true' && b.offsetParent && !(b as HTMLAnchorElement).href)
    .map((b) => ({ b, name: `${screen} ${(b.getAttribute('aria-label') ?? b.textContent ?? '').replace(/\d+/g, '#').trim().slice(0, 60)}` }))
    .filter((x) => !never.test(x.name));
  if (!all.length) return void p.hook!.back();
  const least = Math.min(...all.map((x) => tapped.get(x.name) ?? 0));
  const from = all.filter((x) => (tapped.get(x.name) ?? 0) === least);
  const { b, name } = from[Math.floor(Math.random() * from.length)]!;
  tapped.set(name, least + 1);
  b.scrollIntoView({ block: 'center' });
  const r = b.getBoundingClientRect();
  const more = { bubbles: true, cancelable: true, composed: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, isPrimary: true, pointerType: 'touch', button: 0, detail: 1, pointerId: 7 };
  for (const type of ['pointerdown', 'pointerup', 'click']) if (b.isConnected) b.dispatchEvent(new win.PointerEvent(type, more));
}
