/**
 * The clock of the day. It lives in the saved game, so opening the vote, a role or another screen never
 * loses what is left of it. Every function returns the game itself when there is nothing to change.
 */
import type { DayClock, MafiaGame } from './engine';

/** Shorter than this away from the app is a glance: the clock has simply gone on. */
export const AWAY_MS = 20_000;
const MINUTE = 60_000;

export const totalMs = (g: MafiaGame): number => g.rules.daySeconds * 1000;
/** Never more than it was started with, whatever happens to the time of the phone. */
export const timeLeft = (c: DayClock, now: number): number => Math.max(0, c.ends === null ? c.left : Math.min(c.left, c.ends - now));
export const isRunning = (c: DayClock | undefined): boolean => !!c && c.ends !== null;
/** Nobody has started it yet. */
export const clockWaits = (g: MafiaGame): boolean => !!g.clock && g.clock.ends === null && !g.clock.held && g.clock.left === totalMs(g);

const set = (g: MafiaGame, clock: DayClock): MafiaGame => ({ ...g, clock });

/** A new day. `run`: the tap that opened it also starts the talk. */
export function openClock(g: MafiaGame, now: number, run: boolean): MafiaGame {
  const { clock: _old, ...rest } = g;
  const left = totalMs(g);
  return left > 0 ? { ...rest, clock: { left, ends: run ? now + left : null } } : rest;
}

export function runClock(g: MafiaGame, now: number): MafiaGame {
  const c = g.clock;
  if (!c || c.ends !== null || c.left <= 0) return g;
  return set(g, { left: c.left, ends: now + c.left });
}

export function pauseClock(g: MafiaGame, now: number): MafiaGame {
  const c = g.clock;
  return c && c.ends !== null ? set(g, { left: timeLeft(c, now), ends: null }) : g;
}

/** One more minute; a clock that had run out goes on from it. */
export function addMinute(g: MafiaGame, now: number): MafiaGame {
  const c = g.clock;
  if (!c) return g;
  const was = timeLeft(c, now);
  const left = was + MINUTE;
  return set(g, { left, ends: c.ends !== null || was === 0 ? now + left : null });
}

/** The vote opens: the clock stands. */
export function holdClock(g: MafiaGame, now: number): MafiaGame {
  const c = g.clock;
  if (!c || c.ends === null) return g;
  const left = timeLeft(c, now);
  return set(g, left > 0 ? { left, ends: null, held: true } : { left, ends: null });
}

/** Back to the talk: it goes on from where it stood. */
export function releaseClock(g: MafiaGame, now: number): MafiaGame {
  const c = g.clock;
  return c?.held ? set(g, { left: c.left, ends: now + c.left }) : g;
}

export function goAway(g: MafiaGame, now: number): MafiaGame {
  const c = g.clock;
  return c && c.ends !== null && c.away === undefined ? set(g, { ...c, away: now }) : g;
}

/** After a long absence the clock stands where the table last saw it. */
export function comeBack(g: MafiaGame, now: number): MafiaGame {
  const c = g.clock;
  if (!c || c.away === undefined) return g;
  const { away, ...clock } = c;
  if (clock.ends === null || now - away < AWAY_MS) return set(g, clock);
  return set(g, { left: timeLeft(c, away), ends: null });
}
