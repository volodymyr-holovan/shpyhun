/**
 * What the reviewer has decided. It lives in the browser and, once a folder has been pointed out, in two
 * files next to the page: `korrekturen.json` with what was approved, `zwischenstand.json` with everything.
 */
import { batch, computed, signal } from '@preact/signals';
import type { Plural } from '../src/core/i18n';
import { areas, byId, type Item, type Text } from './items';

declare const __VERSION__: string;

export interface Entry {
  /** The wording wanted, when it is not the one proposed. */
  text?: Text;
  ok?: true;
  note?: string;
  /** When it was touched last: of two files the later decision counts. */
  at: number;
}
const KEY = 'spion-deutsch.pruefung';
export const PAGE_FILE = 'Spion-auf-Deutsch.html';
const DONE_FILE = 'korrekturen.json';
const ALL_FILE = 'zwischenstand.json';

export const entries = signal<ReadonlyMap<string, Entry>>(new Map());
/** Where the reviewer stopped. */
export const place = signal<{ area: string; group: string; page: number; show: string }>({ area: 'start', group: '', page: 0, show: 'alle' });

const isText = (v: unknown): v is Text => typeof v === 'string' || (!!v && typeof v === 'object' && typeof (v as Plural).one === 'string' && typeof (v as Plural).other === 'string');
function readEntries(v: unknown): Map<string, Entry> {
  const out = new Map<string, Entry>();
  if (!v || typeof v !== 'object') return out;
  for (const [id, e] of Object.entries(v as Record<string, Partial<Entry>>)) {
    if (!byId.has(id) || !e || typeof e !== 'object') continue;
    out.set(id, { at: Number(e.at) || 0, ...(isText(e.text) ? { text: e.text } : {}), ...(e.ok ? { ok: true as const } : {}), ...(typeof e.note === 'string' && e.note ? { note: e.note.slice(0, 2000) } : {}) });
  }
  return out;
}

export const same = (a: Text, b: Text): boolean => (typeof a === 'string' || typeof b === 'string' ? a === b : a.one === b.one && a.other === b.other);
export const textOf = (i: Item, all = entries.value): Text => all.get(i.id)?.text ?? i.de;

export function change(i: Item, next: Partial<Entry>): void {
  const all = new Map(entries.peek());
  const e: Entry = { ...all.get(i.id), ...next, at: Date.now() };
  if (e.text !== undefined && same(e.text, i.de)) delete e.text;
  if (!e.ok) delete e.ok;
  if (!e.note) delete e.note;
  // An entry without anything stays as a trace of the change: the file may still say otherwise.
  all.set(i.id, e);
  entries.value = all;
  later();
}
/** Another wording has to be approved anew. */
export const write = (i: Item, text: Text): void => change(i, { text, ok: undefined });
export function approveAll(items: readonly Item[]): void {
  const all = new Map(entries.peek());
  for (const i of items) if (!faults(i, textOf(i, all)).length) all.set(i.id, { ...all.get(i.id), ok: true, at: Date.now() });
  entries.value = all;
  later();
}

const params = (s: string): string[] => (s.match(/\{\w+\}/g) ?? []).sort();
/** What makes a wording unusable: an empty one, or a placeholder that got lost. */
export function faults(i: Item, text: Text): string[] {
  const parts = typeof text === 'string' ? [[text, i.de as string]] : [[text.one, (i.de as Plural).one], [text.other, (i.de as Plural).other]];
  const out: string[] = [];
  for (const [now, was] of parts as [string, string][]) {
    if (!now.trim()) out.push('Der Text ist leer.');
    const want = params(was);
    const got = params(now);
    for (const p of new Set(want)) if (!got.includes(p)) out.push(`${p} fehlt: Dort setzt das Spiel etwas ein.`);
    for (const p of new Set(got)) if (!want.includes(p)) out.push(`${p} kennt das Spiel an dieser Stelle nicht.`);
    if (i.kind === 'content' && now.includes('\n')) out.push('Bitte ohne Zeilenumbruch.');
  }
  return [...new Set(out)];
}

/* ─────────────────────────── How far ─────────────────────────── */

export const progress = computed(() => {
  const out = new Map<string, { done: number; all: number }>();
  for (const a of areas) out.set(a.id, { done: a.items.reduce((n, i) => n + (entries.value.get(i.id)?.ok ? 1 : 0), 0), all: a.items.length });
  return out;
});

/* ─────────────────────────── The files ─────────────────────────── */

const line = (x: unknown) => `    ${JSON.stringify(x)}`;
/** Only what was approved, and remarks: they are written to be read. */
export function corrections(): string {
  const done: string[] = [];
  const notes: string[] = [];
  for (const i of byId.values()) {
    const e = entries.peek().get(i.id);
    if (!e || (!e.ok && !e.note)) continue;
    const now = e.text ?? i.de;
    if (e.ok) done.push(line({ id: i.id, art: same(now, i.de) ? 'unverändert' : i.alt.some((a) => same(a, now)) ? 'Variante' : 'geändert', ...(i.uk !== undefined ? { ukrainisch: i.uk } : {}), vorher: i.de, ...(same(now, i.de) ? {} : { jetzt: now }), ...(e.note ? { anmerkung: e.note } : {}) }));
    else notes.push(line({ id: i.id, text: i.de, anmerkung: e.note }));
  }
  return `{\n  "datei": "Korrekturen zu Spion auf Deutsch",\n  "version": ${JSON.stringify(__VERSION__)},\n  "stand": ${JSON.stringify(new Date().toISOString())},\n  "freigegeben": [\n${done.join(',\n')}\n  ],\n  "anmerkungenOhneFreigabe": [\n${notes.join(',\n')}\n  ]\n}\n`;
}
const everything = (): string => `${JSON.stringify({ version: __VERSION__, place: place.peek(), entries: Object.fromEntries(entries.peek()) })}\n`;

type Folder = FileSystemDirectoryHandle & { queryPermission(o: object): Promise<PermissionState>; requestPermission(o: object): Promise<PermissionState> };
const canPick = 'showDirectoryPicker' in window;
/** `none`: no folder yet; `asleep`: it is known, but the browser wants a click first; `gone`: writing failed. */
export const folder = signal<{ state: 'impossible' | 'none' | 'asleep' | 'ready' | 'gone'; name?: string; elsewhere?: boolean }>({ state: canPick ? 'none' : 'impossible' });
export const savedAt = signal<number | null>(null);
export const keptHere = signal(true);
let handle: Folder | null = null;

const db = (): Promise<IDBDatabase> =>
  new Promise((ok, no) => {
    const q = indexedDB.open('spion-deutsch', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('handles');
    q.onsuccess = () => ok(q.result);
    q.onerror = () => no(q.error);
  });
async function remembered(put?: Folder): Promise<Folder | null> {
  const d = await db();
  return new Promise((ok, no) => {
    const store = d.transaction('handles', put ? 'readwrite' : 'readonly').objectStore('handles');
    const q = put ? store.put(put, 'folder') : store.get('folder');
    q.onsuccess = () => ok(put ?? (q.result as Folder | undefined) ?? null);
    q.onerror = () => no(q.error);
  });
}

async function put(name: string, text: string): Promise<void> {
  const f = await handle!.getFileHandle(name, { create: true });
  const w = await f.createWritable();
  await w.write(text);
  await w.close();
}

let timer: ReturnType<typeof setTimeout> | undefined;
let writing: Promise<void> = Promise.resolve();
export function later(): void {
  try {
    localStorage.setItem(KEY, everything());
    keptHere.value = true;
  } catch {
    keptHere.value = false;
  }
  clearTimeout(timer);
  timer = setTimeout(() => void saveFiles(), 1200);
}
export function saveFiles(): Promise<void> {
  clearTimeout(timer);
  if (!handle || folder.peek().state !== 'ready') return writing;
  writing = writing.then(async () => {
    try {
      await put(ALL_FILE, everything());
      await put(DONE_FILE, corrections());
      savedAt.value = Date.now();
    } catch {
      folder.value = { ...folder.peek(), state: 'gone' };
    }
  });
  return writing;
}

function take(raw: string): void {
  let v: { entries?: unknown; place?: typeof place.value };
  try {
    v = JSON.parse(raw) as typeof v;
  } catch {
    return;
  }
  const all = new Map(entries.peek());
  for (const [id, e] of readEntries(v.entries)) if (e.at > (all.get(id)?.at ?? -1)) all.set(id, e);
  batch(() => {
    entries.value = all;
    if (v.place && typeof v.place.area === 'string' && place.peek().area === 'start') place.value = { ...place.peek(), ...v.place };
  });
}

/** Make the folder ours: read what lies there, then go on writing into it. */
async function use(h: Folder): Promise<void> {
  handle = h;
  const has = (n: string) => h.getFileHandle(n).then((f) => f.getFile()).then((f) => f.text(), () => null);
  const saved = await has(ALL_FILE);
  if (saved) take(saved);
  const beside = await h.getFileHandle(PAGE_FILE).then(() => true, () => false);
  folder.value = { state: 'ready', name: h.name, elsewhere: !beside };
  later();
}
export async function pickFolder(): Promise<void> {
  let h: Folder;
  try {
    h = await (window as unknown as { showDirectoryPicker(o: object): Promise<Folder> }).showDirectoryPicker({ id: 'spion-deutsch', mode: 'readwrite', startIn: 'downloads' });
  } catch {
    return; // closed again
  }
  await use(h);
  await remembered(h).catch(() => {});
}
export async function wakeFolder(): Promise<void> {
  const h = await remembered().catch(() => null);
  if (h && (await h.requestPermission({ mode: 'readwrite' })) === 'granted') await use(h);
}

/** Without a folder: the file goes wherever the browser puts downloads. */
export function download(name = DONE_FILE, text = corrections()): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export const downloadAll = (): void => download(ALL_FILE, everything());
/** A file that the reviewer hands in: the work from another computer. */
export const bring = async (f: File): Promise<void> => {
  take(await f.text());
  later();
};

export async function begin(): Promise<void> {
  const raw = localStorage.getItem(KEY);
  if (raw) take(raw);
  if (!canPick) return;
  const h = await remembered().catch(() => null);
  if (!h) return;
  const may = await h.queryPermission({ mode: 'readwrite' }).catch(() => 'denied' as const);
  if (may === 'granted') await use(h).catch(() => (folder.value = { state: 'gone', name: h.name }));
  else folder.value = { state: 'asleep', name: h.name };
}
/** For the tests: a folder without the browser's dialog. */
export const useFolder = (h: unknown): Promise<void> => use(h as Folder);
