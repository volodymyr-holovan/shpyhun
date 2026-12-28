/**
 * The shelf: files that are too big for the state of a room (docs/concepts/16-broken-telephone.md §6.1).
 *
 * The state is sent whole on every change, so it only names a file by its fingerprint, and the file itself
 * travels once, beside it. A device hands a file in with an action; the host puts it on its shelf and gives
 * the game the fingerprint; new files go to the room just before the state that needs them. A device that
 * misses one asks the host for it, then whoever has it, so the shelf survives the loss of a host. The
 * fingerprint is checked on every device, so it does not matter who sent a file.
 *
 * No I/O, no clock, no randomness, like the node that owns it (./node.ts).
 */
import { sha256 } from '@noble/hashes/sha2.js';
import { MAX_FILE_CHARS } from './protocol';
import type { Timing } from './timing';

/** Characters of files in one message: with its envelope it stays under MAX_BODY_BYTES. */
const MESSAGE_CHARS = 18_000;
/** Files asked for at once: about one or two messages' worth. */
const ASK_AT_ONCE = 8;
/** Files the state does not name (yet, or any more) that are kept at the most. */
const LOOSE_MAX = 40;
/** So often the host is asked before everybody is. */
const ASK_HOST = 2;

const enc = new TextEncoder();
/** 128 bits of SHA-256, 22 characters of base64url. */
export function fingerprint(text: string): string {
  const h = sha256(enc.encode(text)).subarray(0, 16);
  return btoa(String.fromCharCode(...h)).replace(/\+/g, '-').replace(/\//g, '_').slice(0, 22);
}
export const isFingerprint = (x: unknown): x is string => typeof x === 'string' && /^[A-Za-z0-9_-]{22}$/.test(x);

interface Kept {
  text: string;
  /** Put on the shelf. */
  at: number;
  /** Last seen on its way through the room; −∞: never, as far as this device knows. */
  out: number;
}

export class Shelf {
  private readonly kept = new Map<string, Kept>();
  /** What others have asked for, and when this device answers. */
  private readonly asked = new Map<string, number>();
  /** Files the state names and this device does not have, since when. */
  private missing = new Map<string, number>();
  private tries = 0;
  private askAt = -Infinity;
  private changes = 0;
  private listed: { at: number; map: ReadonlyMap<string, string> } = { at: 0, map: new Map() };

  constructor(
    private readonly t: Timing,
    private readonly accept: (text: string) => boolean,
    /** From storage: whoever still misses one of them asks. */
    restore: readonly string[] = [],
  ) {
    for (const text of restore) if (this.fits(text)) this.kept.set(fingerprint(text), { text, at: 0, out: 0 });
    this.changes = this.kept.size ? 1 : 0;
  }

  private fits(text: string): boolean {
    return text.length <= MAX_FILE_CHARS && this.accept(text);
  }

  /** How often the shelf has changed: whoever shows or stores it compares. */
  get version(): number {
    return this.changes;
  }

  /** What is on the shelf, the same map until it changes. */
  list(): ReadonlyMap<string, string> {
    if (this.listed.at !== this.changes) this.listed = { at: this.changes, map: new Map([...this.kept].map(([fp, k]) => [fp, k.text])) };
    return this.listed.map;
  }

  /** A file from this device or from an action; its fingerprint, or null when it is not one of the game's. */
  put(text: string, now: number): string | null {
    if (!this.fits(text)) return null;
    const fp = fingerprint(text);
    if (!this.kept.has(fp)) {
      this.kept.set(fp, { text, at: now, out: -Infinity });
      this.changes++;
    }
    return fp;
  }

  /** Files that came through the room, for whoever asked. */
  receive(texts: readonly string[], now: number): void {
    for (const text of texts) {
      const fp = this.put(text, now);
      if (!fp) continue;
      this.kept.get(fp)!.out = now;
      this.asked.delete(fp);
      if (this.missing.delete(fp)) {
        // It works: the next question may follow at once.
        this.tries = 0;
        this.askAt = Math.min(this.askAt, now + this.t.fileNext);
      }
    }
  }

  /** Somebody misses these; `after`: how long this device leaves the answer to others. */
  wanted(fps: readonly string[], now: number, after: number): void {
    for (const fp of fps) {
      const k = this.kept.get(fp);
      if (k && now - k.out >= this.t.fileAgain && !this.asked.has(fp)) this.asked.set(fp, now + after);
    }
  }

  /** Forget what the state does not name; a file may be here a little before the state that names it. */
  tidy(named: ReadonlySet<string>, now: number): void {
    const loose = [...this.kept].filter(([fp]) => !named.has(fp)).sort((a, b) => b[1].at - a[1].at);
    loose.forEach(([fp, k], i) => {
      if (i < LOOSE_MAX && now - k.at < this.t.fileLoose) return;
      this.kept.delete(fp);
      this.asked.delete(fp);
      this.changes++;
    });
    for (const fp of this.missing.keys()) if (!named.has(fp)) this.missing.delete(fp);
  }

  /**
   * What goes out now, a list for every message: the answers, and on the host the files the room has not
   * seen. Those wait a little for one another, but never longer than the screens can wait for them.
   */
  outgoing(named: ReadonlySet<string>, due: ReadonlySet<string>, host: boolean, now: number): string[][] {
    const go = new Set<string>();
    for (const [fp, at] of this.asked) if (now >= at) go.add(fp);
    if (host) {
      const fresh = [...this.kept].filter(([fp, k]) => k.out === -Infinity && named.has(fp));
      const size = fresh.reduce((n, [, k]) => n + k.text.length, 0);
      if (size >= MESSAGE_CHARS || fresh.some(([fp, k]) => due.has(fp) || now - k.at >= this.t.fileGather)) for (const [fp] of fresh) go.add(fp);
    }
    const out: string[][] = [];
    let room = 0;
    for (const fp of go) {
      const k = this.kept.get(fp);
      this.asked.delete(fp);
      if (!k) continue;
      k.out = now;
      if (k.text.length > room) {
        out.push([]);
        room = MESSAGE_CHARS;
      }
      out[out.length - 1]!.push(k.text);
      room -= k.text.length;
    }
    return out;
  }

  /** The question to the room, when something has been missing for longer than it takes to arrive. `any`: whoever has it may answer. */
  question(named: ReadonlySet<string>, due: ReadonlySet<string>, host: boolean, now: number): { w: string[]; any: boolean } | null {
    for (const fp of named) if (!this.kept.has(fp) && !this.missing.has(fp)) this.missing.set(fp, now);
    if (!this.missing.size) {
      this.tries = 0;
      return null;
    }
    if (now < this.askAt) return null;
    const late = [...this.missing].filter(([fp, since]) => now - since >= (due.has(fp) ? this.t.fileGrace : this.t.fileLazy)).map(([fp]) => fp);
    if (!late.length) return null;
    const w = [...late.filter((fp) => due.has(fp)), ...late.filter((fp) => !due.has(fp))].slice(0, ASK_AT_ONCE);
    this.askAt = now + this.t.fileRetry[Math.min(this.tries, this.t.fileRetry.length - 1)]!;
    this.tries++;
    return { w, any: host || this.tries > ASK_HOST };
  }
}
