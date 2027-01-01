/** The phones of the page: the friend's own one and those of the bots. */
import { signal } from '@preact/signals';
import type { Hook } from '../src/review-hook';
import { Bot } from './bot';
import { byId, dangerous, GAMES, type Item } from './items';
import { Phone } from './phone';
import { entries, same, textOf } from './state';
import type { Params } from '../src/core/i18n';

/* ─────────────────────────── The friend's phone ─────────────────────────── */

/** The bots that are in a room. */
export const crew = signal<readonly Member[]>([]);
export const mine = new Phone('Dein Handy', { keep: 'spion-deutsch.handy' });
/** What this phone has said lately: a text → its keys, the latest last. */
export const said = new Map<string, Map<string, Params | undefined>>();
export const room = signal<{ game: string; code: string | null } | null>(null);
const avoid = dangerous();

/** The corrections as they are now, on a phone. */
function correct(h: Hook, all: readonly Item[]): void {
  for (const i of all) if (i.kind === 'message') h.reword(i.key!, textOf(i));
}
const changedLines = (game: string): Map<string, string> => {
  const out = new Map<string, string>();
  for (const [id, e] of entries.peek()) {
    const i = byId.get(id);
    if (i?.kind === 'content' && i.area === game && typeof e.text === 'string') out.set(i.de as string, e.text);
  }
  return out;
};
const reworded = (): Item[] => [...entries.peek()].flatMap(([id, e]) => (e.text !== undefined && byId.get(id)?.kind === 'message' ? [byId.get(id)!] : []));

/** For the recorder: told of every phone that starts. */
export const started: { tell: ((p: Phone) => void) | null } = { tell: null };
function prepare(p: Phone): void {
  p.onStart = (h) => {
    if (started.tell) started.tell(p);
    else if (p === mine)
      h.review.said = (key, params, text) => {
        const keys = said.get(text) ?? new Map<string, Params | undefined>();
        keys.delete(key);
        keys.set(key, params);
        said.set(text, keys);
      };
    // Before the games' own words have come, a correction of them would be written over.
    void h.load().then(() => {
      correct(h, reworded());
      for (const g of GAMES) {
        const lines = changedLines(g);
        if (lines.size) h.correctContent(g, lines);
      }
    });
  };
}
prepare(mine);

let before = entries.peek();
entries.subscribe((now) => {
  const was = before;
  before = now;
  const phones = [mine, ...crew.peek().map((m) => m.phone)].filter((p) => p.hook);
  if (!phones.length || was === now) return;
  const messages: Item[] = [];
  const games = new Set<string>();
  for (const [id, e] of now) {
    const i = byId.get(id)!;
    const old = was.get(id)?.text ?? i.de;
    if (same(old, e.text ?? i.de)) continue;
    if (i.kind === 'message') messages.push(i);
    else if (i.kind === 'content') games.add(i.area);
  }
  for (const p of phones) {
    correct(p.hook!, messages);
    for (const g of games) p.hook!.correctContent(g, changedLines(g));
  }
});

/* ─────────────────────────── Bots on one phone ─────────────────────────── */

export type Help = 'off' | 'others' | 'all';
export const help = signal<Help>('off');
export const me = signal('Spieler 1');
const onePhone = new Bot(mine, {
  pace: () => 700,
  avoid,
  mine: () => (help.peek() === 'all' ? null : me.peek()),
});
export function setHelp(h: Help): void {
  help.value = h;
  if (h === 'off') onePhone.stop();
  else onePhone.start();
}

/* ─────────────────────────── Bots in a room ─────────────────────────── */

export interface Member {
  name: string;
  phone: Phone;
  bot: Bot;
  state: ReturnType<typeof signal<'comes' | 'plays' | 'waits' | 'paused' | 'outside'>>;
}
const NAMES = ['Mara', 'Jonas', 'Leni', 'Cem', 'Frieda', 'Oskar', 'Aylin', 'Theo', 'Nele', 'Anton', 'Paula', 'Emil'];
/** Where the frames of the bots live; they are never taken out of the page, or they would start anew. */
export const quarters = document.createElement('div');

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

async function enter(m: Member, game: string, code: string): Promise<void> {
  const h = m.phone.hook!;
  await h.join(game, code);
  for (let n = 0; n < 60 && !h.room(); n++) {
    await sleep(400);
    const doc = m.phone.doc;
    const dialog = doc.querySelector('[role="alertdialog"], [role="dialog"]');
    const field = doc.querySelector<HTMLInputElement>('#online-name');
    if (!dialog && field && field.value !== m.name) {
      field.value = m.name;
      field.dispatchEvent(new m.phone.win.InputEvent('input', { bubbles: true }));
      continue;
    }
    const go = (dialog ?? doc).querySelector<HTMLButtonElement>('.btn--primary:not(:disabled)');
    if (n % 8 === 1) go?.click();
  }
  m.state.value = h.room() ? 'plays' : 'outside';
  if (h.room()) m.bot.start();
}

export function call(): void {
  const r = room.peek();
  if (!r?.code || crew.peek().length >= 11) return;
  const name = NAMES.find((n) => !crew.peek().some((m) => m.name === n))!;
  const phone = new Phone(name);
  prepare(phone);
  const state = signal<'comes' | 'plays' | 'waits' | 'paused' | 'outside'>('comes');
  const bot = new Bot(phone, { pace: () => 1400, avoid, onState: (s) => state.peek() !== 'paused' && (state.value = s) });
  const m: Member = { name, phone, bot, state: state as Member['state'] };
  const box = document.createElement('div');
  box.className = 'bot';
  const title = document.createElement('p');
  title.className = 'bot__name';
  const screen = document.createElement('div');
  screen.className = 'bot__screen';
  screen.append(phone.frame);
  box.append(title, screen);
  quarters.append(box);
  crew.value = [...crew.peek(), m];
  void phone.start().then(() => enter(m, r.game, r.code!));
}
export function dismiss(m: Member): void {
  m.bot.stop();
  m.phone.frame.closest('.bot')?.remove();
  crew.value = crew.peek().filter((x) => x !== m);
}
export function pause(m: Member): void {
  if (m.bot.running) m.bot.stop();
  else m.bot.start();
  m.state.value = m.bot.running ? 'plays' : 'paused';
}

// The app says nothing about its rooms; it is asked.
setInterval(() => {
  const now = mine.hook?.room() ?? null;
  const was = room.peek();
  if (now?.code !== was?.code || now?.game !== was?.game) {
    room.value = now;
    if (!now) crew.peek().forEach(dismiss);
  }
}, 700);

/* ─────────────────────────── «Text wählen» ─────────────────────────── */

/** The items a text on the phone's screen comes from, the likeliest first. */
export function itemsAt(x: number, y: number): Item[] {
  const doc = mine.doc;
  const h = mine.hook;
  if (!h) return [];
  const els = doc.elementsFromPoint(x, y);
  const game = h.screen().split('/')[0]!;
  const texts: string[] = [];
  for (const el of els.slice(0, 4)) {
    const near = [...el.querySelectorAll('*'), el].flatMap((e) => [...e.childNodes].filter((n) => n.nodeType === 3 && n.textContent!.trim()).map((n) => ({ n, text: n.textContent! })));
    const range = doc.createRange();
    const hit = near.map((t) => {
      range.selectNodeContents(t.n);
      const r = range.getBoundingClientRect();
      const dx = Math.max(r.left - x, 0, x - r.right);
      const dy = Math.max(r.top - y, 0, y - r.bottom);
      return { text: t.text, far: Math.hypot(dx, dy) };
    });
    hit.sort((a, b) => a.far - b.far);
    texts.push(...hit.slice(0, 3).map((t) => t.text));
    for (const a of ['placeholder', 'aria-label']) {
      const v = el.getAttribute(a);
      if (v) texts.push(v);
    }
    if (texts.length) break;
  }
  const out: Item[] = [];
  const add = (i?: Item) => i && !out.includes(i) && out.push(i);
  const find = (text: string) => {
    for (const key of [...(said.get(text)?.keys() ?? [])].reverse()) add(byId.get(key));
    add(byId.get(`${game}#${text}`));
  };
  for (const raw of texts) {
    const text = raw.trim();
    find(raw);
    find(text);
    if (out.length) break;
    // Put together from several, or a part of a line of a list.
    const inside = [...said.keys()].filter((s) => s.length > 2 && text.includes(s)).sort((a, b) => b.length - a.length)[0];
    if (inside) find(inside);
    for (const i of byId.values()) if (i.kind === 'content' && i.area === game && (i.de as string).split(/\s*[|=;]\s*/).includes(text)) add(i);
    if (out.length) break;
  }
  return out;
}
