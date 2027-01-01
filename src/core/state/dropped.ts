/**
 * The room this phone fell out of (docs/concepts/07-online.md §18.4): what the menu offers to go back
 * to. The offline path reads only these few fields of the saved session; everything else in it belongs
 * to src/core/net/store.ts, which keeps this up to date while online play is loaded.
 */
import { effect, signal } from '@preact/signals';
import { readCode } from '../logic/room-code';
import { isObj, own, type Reader } from './data';
import { schedule } from './storage';

export const K_SESSION = 'net:session';
/** A saved room is worth going back to for this long. */
export const SESSION_MAX_AGE = 6 * 60 * 60_000;

/** Where the game stood: nobody is called back to a game that is over. */
export type Stage = 'lobby' | 'game' | 'over';

export interface Dropped {
  game: string;
  /** In its one spelling (formatted for the screen by whoever shows it). */
  code: string;
  stage: Stage;
  /** The player left with the button. */
  left: boolean;
}

export const dropped = signal<Dropped | null>(null);

export const parseStage = (x: unknown): Stage => (x === 'lobby' || x === 'over' ? x : 'game');

/** The few fields of a saved session, or null: too old, damaged (the net store reports that) or not there. */
export function parseDropped(raw: string | undefined, now = Date.now()): Dropped | null {
  if (!raw) return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObj(v)) return null;
  const game = own(v, 'game');
  const code = readCode(String(own(v, 'code') ?? ''));
  const at = own(v, 'savedAt');
  if (typeof game !== 'string' || !code || typeof at !== 'number' || Math.abs(now - at) > SESSION_MAX_AGE) return null;
  return { game, code, stage: parseStage(own(v, 'stage')), left: own(v, 'left') === true };
}

/** Read once at the start. */
export function bootDropped(raw: string | undefined): void {
  const d = parseDropped(raw);
  dropped.value = d && d.stage !== 'over' ? d : null;
}

/** The code of the room whose notice was closed: nothing asks about it again, but «Кімната» still leads back. */
const K_HUSHED = 'net:hushed';
export const hushed = signal('');

/** «×» on the notice of the menu. */
export function hushDropped(): void {
  const code = dropped.peek()?.code;
  if (!code) return;
  hushed.value = code;
  schedule(K_HUSHED, () => ({ code }), 0);
}
/** Trying a code makes the store forget what was offered: `back()` offers it again when nothing came of the try. */
export function keepDropped(code: string): () => void {
  const was = dropped.peek();
  const quiet = hushed.peek();
  return () => {
    if (!was || was.code === code) return; // the very room that was tried: the store knows better by now
    dropped.value = was;
    if (!quiet) return;
    hushed.value = quiet;
    schedule(K_HUSHED, () => ({ code: quiet }), 0);
  };
}
/** After `bootDropped`. */
export function bootHushed(read: Reader): void {
  const code = read(K_HUSHED, (v) => (isObj(v) ? readCode(String(own(v, 'code') ?? '')) : null));
  if (code && code === dropped.peek()?.code) hushed.value = code;
}
// Back in a room: if the phone falls out of it again, that is news.
effect(() => {
  if (dropped.value || !hushed.peek()) return;
  hushed.value = '';
  schedule(K_HUSHED, () => undefined, 0);
});
