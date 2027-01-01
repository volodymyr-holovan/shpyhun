/**
 * Where a text is used: screens of the real app, kept as they stood (scripts/review-places.mjs), drawn again
 * with the app's own styles and with the texts as they are now.
 */
import type { Plural } from '../src/core/i18n';
import { byId, slotOf, type Item, type Text } from './items';
import { theApp, unpack } from './phone';
import { textOf } from './state';

/** A text on a kept screen: its key (or `#game` for content, with the line it was), and what was put into it. */
export type Mark = [key: string, params?: Record<string, string | number>, line?: string];
export interface Kept {
  /** Classes of <html>. */
  c: string;
  /** The body. `<!--t3-->` stands before the text of mark 3; `data-t="aria-label:4"` on an element. `\u0001n\u0001`: a picture of the common stock. */
  h: string;
  m: Mark[];
}
interface Stock {
  screens: Kept[];
  svg: string[];
}
let stock: Promise<{ screens: Kept[]; svg: string[]; at: Map<string, number[]> }> | null = null;
export const places = () =>
  (stock ??= unpack('places').then((raw) => {
    const s = JSON.parse(raw) as Stock;
    const at = new Map<string, number[]>();
    const behind = new Map<string, number[]>();
    s.screens.forEach((k, i) => {
      const top = k.h.lastIndexOf('class="layer');
      k.m.forEach(([key, , line], n) => {
        const id = line ? `${key}=${line}` : key;
        const where = Math.max(k.h.indexOf(`<!--t${n}-->`), k.h.search(new RegExp(`data-t="[^"]*:${n}[",]`)));
        const into = where < top ? behind : at;
        const list = into.get(id) ?? [];
        if (list.at(-1) !== i) into.set(id, [...list, i]);
      });
    });
    // A text under an open sheet can hardly be read: only if it is seen nowhere else.
    for (const [id, list] of behind) if (!at.has(id)) at.set(id, list);
    return { ...s, at };
  }));

/** The slot of a text that has no place: it is drawn as a notice. */
export const NOTICE = '#notice';
/** The screens a text is on; for a word of a game, those on which such a word stands. */
export async function screensOf(i: Item): Promise<{ screen: number; slot: string }[]> {
  const p = await places();
  const of = (slot: string) => (p.at.get(slot) ?? []).map((screen) => ({ screen, slot }));
  if (i.kind === 'message') {
    const own = of(i.key!);
    if (own.length || i.key!.endsWith('.description')) return own;
    // Nobody could bring it up. A rule or an error is read as a notice: on any screen of its game.
    const near = p.screens.findIndex((k) => k.m.some((m) => m[0].startsWith(`${i.key!.split('.')[0]}.home.`)));
    return near < 0 ? [] : [{ screen: near, slot: NOTICE }];
  }
  if (i.kind !== 'content') return [];
  const own = of(`${slotOf(i)}=${i.de as string}`);
  const like = [...p.at.keys()].filter((k) => k.startsWith(`${slotOf(i)}=`)).flatMap(of);
  const any = [...p.at.keys()].filter((k) => k.startsWith(`#${i.area}/`) && !k.includes('/Name=')).flatMap(of);
  const all = own.length ? own : like.length ? like : any;
  return all.filter((x, n) => all.findIndex((y) => y.screen === x.screen) === n).slice(0, 12);
}

/** What stands in the placeholders of a text that is shown as a notice. */
const EXAMPLE = { n: 3, count: 3, max: 24, min: 3, total: 24, name: 'Mara', names: 'Mara, Jonas', a: 'Mara', b: 'Jonas', word: 'Gurke', place: 'Bahnhof', location: 'Bahnhof', code: 'A7K3M', time: '2:30', team: 'Igelbande' };
const rules = new Intl.PluralRules('de');
const fill = (s: string, params?: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (all, k: string) => String(params?.[k] ?? all));
export function say(text: Text, params?: Record<string, string | number>): string {
  return fill(typeof text === 'string' ? text : ((text as unknown as Record<string, string>)[rules.select(Number(params?.n ?? 2))] ?? (text as Plural).other), params);
}

/** A line of a list may hold a word and what belongs to it; on the screen they stand apart. */
const parts = (line: string): string[] => line.split(/\s*[|=;]\s*/);

/**
 * Draws a kept screen into a frame. `slot`: whose text is looked for; `put`: what stands there now.
 * Returns what the text is drawn in, and whether it is only read out.
 */
export async function draw(frame: HTMLIFrameElement, screen: number, target: { slot: string; item: Item }): Promise<{ found: Range | Element | null; aloud: boolean }> {
  const [{ css }, p] = [await theApp(), await places()];
  const k = p.screens[screen]!;
  const doc = frame.contentDocument!;
  if (!doc.getElementById('app-css')) {
    const style = doc.createElement('style');
    style.id = 'app-css';
    style.textContent = `${css}\n*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition:none!important}\nbody{pointer-events:none}`;
    doc.head.append(style);
    await doc.fonts.ready;
  }
  doc.documentElement.className = k.c;
  doc.documentElement.lang = 'de';
  doc.body.innerHTML = k.h.replace(/\u0001(\d+)\u0001/g, (_, n: string) => p.svg[Number(n)]!);

  let found: Range | Element | null = null;
  let aloud = false;
  const wanted = (m: Mark) => (m[2] !== undefined ? `${m[0]}=${m[2]}` : m[0]) === target.slot;
  const now = (m: Mark, was: string): string => {
    if (m[2] === undefined) {
      const item = byId.get(m[0]);
      if (!item) return was;
      return m[1]?.side === undefined ? say(textOf(item), m[1]) : ((textOf(item) as string).split('{value}')[Number(m[1].side)] ?? '').trim();
    }
    // Content: the word itself, or the one that was asked for in the place of another.
    const item = wanted(m) ? target.item : byId.get(`${m[0].slice(1).split('/')[0]}#${m[2]}`);
    if (!item) return was;
    const at = Number(m[1]?.part ?? 0);
    return parts(textOf(item) as string)[at] ?? was;
  };
  if (target.slot === NOTICE) {
    const line = doc.createElement('span');
    line.className = 'toast__text';
    line.textContent = say(textOf(target.item), EXAMPLE);
    const box = doc.createElement('div');
    box.className = 'toasts';
    box.innerHTML = '<div class="toast"></div>';
    box.firstElementChild!.append(line);
    doc.body.append(box);
    found = line;
  }
  const walk = doc.createTreeWalker(doc.body, NodeFilter.SHOW_COMMENT);
  const marks: [globalThis.Text, Mark][] = [];
  while (walk.nextNode()) {
    const n = /^t(\d+)$/.exec((walk.currentNode as Comment).data)?.[1];
    const text = walk.currentNode.nextSibling;
    if (n && text?.nodeType === 3) marks.push([text as globalThis.Text, k.m[Number(n)]!]);
  }
  for (const [node, m] of marks) {
    const was = node.data;
    const lead = /^\s*/.exec(was)![0];
    const tail = /\s*$/.exec(was)![0];
    node.data = lead + now(m, was.trim()) + tail;
    if (!found && wanted(m)) {
      found = doc.createRange();
      found.selectNodeContents(node);
    }
  }
  for (const el of doc.querySelectorAll<HTMLElement>('[data-t]'))
    for (const one of el.dataset.t!.split(',')) {
      const [attr, n] = one.split(':') as [string, string];
      const m = k.m[Number(n)]!;
      el.setAttribute(attr, now(m, el.getAttribute(attr) ?? ''));
      if (!found && wanted(m)) {
        found = el;
        aloud = attr !== 'placeholder' && attr !== 'value';
      }
    }
  // A notice that happened to be there when the screen was kept.
  const inside = (found as Range | null)?.startContainer ?? (found as Node | null);
  for (const x of doc.querySelectorAll('.toasts')) if (!inside || !x.contains(inside)) x.remove();
  for (const el of doc.querySelectorAll<HTMLElement>('[data-scroll]')) el.scrollTop = Number(el.dataset.scroll);
  fit(doc);
  const el = found instanceof (doc.defaultView as unknown as { Element: typeof Element }).Element ? (found as Element) : (found as Range | null)?.startContainer.parentElement;
  el?.scrollIntoView({ block: 'center' });
  return { found, aloud };
}

/** Names and words that are made as large as their place allows; here once, after the drawing. */
function fit(doc: Document): void {
  const win = doc.defaultView!;
  for (const el of doc.querySelectorAll<HTMLElement>('.fit')) {
    const box = el.parentElement!;
    const max = Number(el.dataset.max ?? 88);
    el.style.fontSize = `${max}px`;
    const css = win.getComputedStyle(box);
    const w = box.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
    const h = box.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom) || Infinity;
    for (let size = max; size >= 20; size -= 2) {
      el.style.fontSize = `${size}px`;
      if (el.scrollWidth <= w + 1 && el.scrollHeight <= h + 1) break;
    }
  }
  // The name on a game's start screen (src/core/ui/home.tsx).
  for (const el of doc.querySelectorAll<HTMLElement>('.home__name')) {
    el.style.fontSize = '';
    const words = doc.createRange();
    words.selectNodeContents(el);
    for (let size = parseFloat(win.getComputedStyle(el).fontSize); size > 28 && words.getBoundingClientRect().right > win.innerWidth - 14; ) el.style.fontSize = `${--size}px`;
  }
}

/** Does the text still fit where it stands? Null: it does. */
export function trouble(doc: Document, found: Range | Element | null): string | null {
  if (!found) return null;
  const win = doc.defaultView as Window & typeof globalThis;
  if (doc.documentElement.scrollWidth > win.innerWidth + 1) return 'Der Bildschirm wird dadurch breiter als das Handy.';
  const r = found.getBoundingClientRect();
  let el = found instanceof win.Element ? (found as Element) : (found as Range).startContainer.parentElement;
  if (r.right > win.innerWidth + 1 || r.left < -1) return 'Der Text läuft aus dem Bildschirm.';
  for (let n = 0; el && el !== doc.body && n < 6; el = el.parentElement, n++) {
    const css = win.getComputedStyle(el);
    if (css.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1) return 'Der Text wird hier mit … abgeschnitten.';
    if (/hidden|clip/.test(css.overflowX) && el.scrollWidth > el.clientWidth + 2) return 'Der Text wird hier abgeschnitten.';
    if (el.tagName === 'BUTTON') {
      const b = el.getBoundingClientRect();
      if (r.right > b.right + 1 || r.left < b.left - 1 || r.bottom > b.bottom + 1) return 'Der Text passt nicht in den Knopf.';
      break;
    }
  }
  return null;
}
