/**
 * One phone of the page: a frame with the whole app in it. The app's own code is not changed; it only gets
 * another storage, history, network and clock handed in (the frames of one page share the real ones).
 */
import type { Hook } from '../src/review-hook';
import { SocketHere } from './hub';

/** The built app, unpacked once (scripts/build-review.mjs packs it into the page). */
export interface App {
  js: string;
  css: string;
}

export async function unpack(id: string): Promise<string> {
  const packed = document.getElementById(id)!.textContent!.trim();
  const bytes = Uint8Array.from(atob(packed), (c) => c.charCodeAt(0));
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}
let app: Promise<App> | null = null;
export const theApp = (): Promise<App> => (app ??= Promise.all([unpack('app-js'), unpack('app-css')]).then(([js, css]) => ({ js, css })));

/** The storage of one phone. `keep`: where it outlives the page. */
class Shelf implements Storage {
  [name: string]: unknown;
  private readonly all: Map<string, string>;
  constructor(private readonly keep?: string) {
    let saved: [string, string][] = [];
    try {
      saved = keep ? (JSON.parse(localStorage.getItem(keep) ?? '[]') as [string, string][]) : [];
    } catch {
      /* a new phone then */
    }
    this.all = new Map(saved);
  }
  private save(): void {
    try {
      if (this.keep) localStorage.setItem(this.keep, JSON.stringify([...this.all]));
    } catch {
      /* full: the game goes on without being kept */
    }
  }
  get length(): number {
    return this.all.size;
  }
  key = (i: number): string | null => [...this.all.keys()][i] ?? null;
  getItem = (k: string): string | null => this.all.get(k) ?? null;
  setItem = (k: string, v: string): void => {
    this.all.set(k, String(v));
    this.save();
  };
  removeItem = (k: string): void => {
    this.all.delete(k);
    this.save();
  };
  clear = (): void => {
    this.all.clear();
    this.save();
  };
}

/** Frames share the history of the page; the app steps through its own. */
function historyOf(win: Window): History {
  const all: unknown[] = [null];
  let at = 0;
  const go = (n = 0) => {
    const to = at + n;
    if (!n || to < 0 || to >= all.length) return;
    at = to;
    win.setTimeout(() => win.dispatchEvent(new (win as unknown as { PopStateEvent: typeof PopStateEvent }).PopStateEvent('popstate', { state: all[at] })), 0);
  };
  return {
    scrollRestoration: 'manual',
    get length() {
      return all.length;
    },
    get state() {
      return all[at];
    },
    pushState(s: unknown) {
      all.splice(++at);
      all.push(s);
    },
    replaceState(s: unknown) {
      all[at] = s;
    },
    go,
    back: () => go(-1),
    forward: () => go(1),
  } as History;
}

/** A clock that can be put forward: nobody waits out a timer to read what is said at its end. */
function clockOf(win: Window, ahead: { ms: number }): DateConstructor {
  const Real = (win as unknown as { Date: DateConstructor }).Date;
  return class extends Real {
    constructor(...a: []) {
      if (a.length) super(...a);
      else super(Real.now() + ahead.ms);
    }
    static override now(): number {
      return Real.now() + ahead.ms;
    }
  } as unknown as DateConstructor;
}

const NAMES = ['localStorage', 'sessionStorage', 'history', 'WebSocket', 'Date'] as const;

export class Phone {
  readonly frame: HTMLIFrameElement;
  readonly ahead = { ms: 0 };
  hook: Hook | null = null;
  private readonly shelf: Shelf;
  private coming: Promise<Hook> | null = null;
  private ready: (h: Hook) => void = () => {};
  /** Called with every start of the app in the frame, before its first screen is used. */
  onStart: ((h: Hook) => void) | null = null;

  constructor(
    readonly name: string,
    private readonly o: { keep?: string } = {},
  ) {
    this.shelf = new Shelf(o.keep);
    this.frame = document.createElement('iframe');
    this.frame.title = name;
    this.frame.className = 'phone__frame';
    this.frame.addEventListener('load', () => void this.boot());
  }

  get win(): Window & typeof globalThis {
    return this.frame.contentWindow as Window & typeof globalThis;
  }
  get doc(): Document {
    return this.frame.contentDocument!;
  }

  /** Put the frame on the page first: a frame outside of it has no document. */
  start(): Promise<Hook> {
    return (this.coming ??= new Promise<Hook>((ready) => {
      this.ready = ready;
      this.frame.srcdoc = '<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Spion</title></head><body><div id="app"></div></body></html>';
    }));
  }

  /** With every load of the frame, one that the app asked for itself included. */
  private async boot(): Promise<void> {
    const a = await theApp();
    const w = this.win;
    if (!w || !this.coming) return;
    (w as unknown as { __offered: (h: Hook) => void }).__offered = (h) => {
      this.hook = h;
      this.onStart?.(h);
      this.ready(h);
    };
    const style = this.doc.createElement('style');
    style.textContent = a.css;
    this.doc.head.append(style);
    // The phones of the bots keep still: ten of them would hoot and speak at once.
    if (!this.o.keep) for (const sound of ['AudioContext', 'webkitAudioContext', 'speechSynthesis']) Object.defineProperty(w, sound, { value: undefined, configurable: true });
    new (w as unknown as { Function: FunctionConstructor }).Function(...NAMES, a.js)(this.shelf, new Shelf(), historyOf(w), SocketHere, clockOf(w, this.ahead));
  }

  /** As if the app had been closed and opened again. `fresh`: and everything forgotten. */
  restart(fresh = false): Promise<Hook> {
    if (fresh) this.shelf.clear();
    this.coming = null;
    this.hook = null;
    return this.start();
  }

  /** What is kept on this phone, to start another one from the same place. */
  saved(): [string, string][] {
    return Array.from({ length: this.shelf.length }, (_, i) => this.shelf.key(i)!).map((k) => [k, this.shelf.getItem(k)!]);
  }
}
