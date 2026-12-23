/**
 * «Бункер» offline state (`bunker:game`, docs/concepts/09-bunker.md §2.4–§2.14, §4.2): the shared
 * game plus the one-phone fields (names, deal progress, the turn sub-state, public re-check counters,
 * the clock), the pure steps of the deal and the turn, and the resume rules of the reload table (§2.14).
 *
 * The dossier on screen is a view state, persisted with an immediate flush, so a reload never shows
 * a private dossier: an open one resumes hidden (A′), and a committed turn only ever on its public card.
 */
import { endTurn, leave, reveal, revealsDue, startCircle, startGame, type BunkerGame } from './engine';

/** Deal: the cover (A), the open dossier (B), or seen and hidden (A′). */
export type DealView = 'cover' | 'open' | 'hidden';
/** Turn: the cover, the private picker, hidden without a commit (A′), or the public card after the commit. */
export type TurnView = 'cover' | 'private' | 'hidden' | 'public';

export interface OfflineState {
  game: BunkerGame;
  /** Optional typed names per seat ('' = none). */
  names: string[];
  /** The player the deal is at. */
  dealIdx: number;
  dealView: DealView;
  /** Deal re-opens per seat («Глянути ще раз»). */
  opens: number[];
  turnView: TurnView;
  /** Public re-check counters per dossier («Моє досьє», «Відкрити знову»). */
  checks: number[];
  /** When the state was last saved (ms), so a stale game is not offered forever. */
  saved: number;
  clock?: Clock;
}

/**
 * The clock on the table. It belongs to one scene (`key`), so whoever comes back to that scene (from
 * a dossier, from a vote opened too early, after a reload) finds the time that was left.
 */
export interface Clock {
  key: string;
  /** Milliseconds left while it stands. */
  left: number;
  /** When it runs out, while it runs. */
  ends: number | null;
  /** Stopped because its screen was covered, not by a tap: it goes on by itself. */
  held?: true;
  /** When the app went out of sight, while the clock runs. */
  away?: number;
}
/** Shorter than this away from the app is a glance: the clock has simply gone on. */
export const AWAY_MS = 20_000;
export const CLOCK_MAX = 60 * 60_000;

export function createOffline(game: BunkerGame, names: readonly string[], now: number): OfflineState {
  return {
    game,
    names: Array.from({ length: game.n }, (_, i) => names[i] ?? ''),
    dealIdx: 0,
    dealView: 'cover',
    opens: new Array<number>(game.n).fill(0),
    turnView: 'cover',
    checks: new Array<number>(game.n).fill(0),
    saved: now,
  };
}

const bump = (a: readonly number[], i: number): number[] => a.map((x, j) => (j === i ? Math.min(999, x + 1) : x));

/* ─────────────────────────── Deal ─────────────────────────── */

/** «Відкрити досьє» on the cover, or «Глянути ще раз» from A′ (counted publicly). */
export function dealOpen(s: OfflineState): OfflineState {
  if (s.game.phase !== 'deal' || s.dealView === 'open') return s;
  return { ...s, dealView: 'open', opens: s.dealView === 'hidden' ? bump(s.opens, s.dealIdx) : s.opens };
}

/** Blur, pagehide, capture or 60 s idle: the open dossier hides (A′). */
export function dealHide(s: OfflineState): OfflineState {
  if (s.game.phase !== 'deal' || s.dealView !== 'open') return s;
  return { ...s, dealView: 'hidden' };
}

/** «Передати»: hide and hand over in one action; after the last player, round 1. */
export function dealPass(s: OfflineState): OfflineState {
  if (s.game.phase !== 'deal' || s.dealView === 'cover') return s;
  if (s.dealIdx + 1 >= s.game.n) return { ...s, dealView: 'cover', game: startGame(s.game), turnView: 'cover' };
  return { ...s, dealIdx: s.dealIdx + 1, dealView: 'cover' };
}

/* ─────────────────────────── Turn ─────────────────────────── */

/** The speaker's cover → the private picker (round 2 on; round 1 has public cards only). */
export function turnOpen(s: OfflineState): OfflineState {
  if (s.game.phase !== 'turn' || revealsDue(s.game, s.game.turn) === 0) return s;
  if (s.turnView === 'cover') return { ...s, turnView: 'private' };
  if (s.turnView === 'hidden') return { ...s, turnView: 'private', checks: bump(s.checks, s.game.turn) };
  return s;
}

/** «Сховати», blur or idle in the picker: hidden, nothing committed. */
export function turnHide(s: OfflineState): OfflineState {
  if (s.game.phase !== 'turn' || s.turnView !== 'private') return s;
  return { ...s, turnView: 'hidden' };
}

/** «Розкрити»: commit the reveal; from now on the turn resumes only on its public card. */
export function turnCommit(s: OfflineState, cats: readonly number[]): OfflineState {
  if (s.game.phase !== 'turn' || s.turnView !== 'private') return s;
  const game = reveal(s.game, s.game.turn, cats);
  if (game === s.game) return s;
  return { ...s, game, turnView: 'public' };
}

/**
 * «Далі № 4» / «До обговорення» from the public card (round 1: straight from the card), or
 * «Пропустити хід» from the cover. A turn cannot be left from the picker.
 */
export function turnNext(s: OfflineState): OfflineState {
  if (s.game.phase !== 'turn' || s.turnView === 'private') return s;
  const game = endTurn(s.game);
  return { ...s, game, turnView: game.phase === 'turn' && game.round === 1 ? 'public' : 'cover' };
}

/** Round 1 opens on the speaker's public profession card. */
export const turnStartView = (g: BunkerGame): TurnView => (g.round === 1 ? 'public' : 'cover');

/** «Почати коло»: the circle starts on the first speaker's cover (round 1: their public card). */
export function circleStart(s: OfflineState): OfflineState {
  const game = startCircle(s.game);
  if (game === s.game) return s;
  return { ...s, game, turnView: turnStartView(game) };
}

/** «Гравець пішов»: if the turn passed on, the next speaker starts on their cover. */
export function playerLeft(s: OfflineState, seat: number): OfflineState {
  const game = leave(s.game, seat);
  if (game === s.game) return s;
  const moved = s.game.phase === 'turn' && (game.phase !== 'turn' || game.turn !== s.game.turn);
  return { ...s, game, turnView: moved ? turnStartView(game) : s.turnView };
}

/** «Моє досьє» → a dossier's cover → «Відкрити досьє»: counted on that dossier. */
export function recheck(s: OfflineState, seat: number): OfflineState {
  if (!Number.isInteger(seat) || seat < 0 || seat >= s.game.n) return s;
  return { ...s, checks: bump(s.checks, seat) };
}

/** Public audit counts per dossier: deal re-opens plus later re-checks. */
export const auditCounts = (s: OfflineState): number[] => s.checks.map((c, i) => c + (s.opens[i] ?? 0));

/* ─────────────────────────── The clock ─────────────────────────── */

/** Never more than it was started with, whatever happens to the time of the phone. */
export const clockLeft = (c: Clock, now: number): number => (c.ends === null ? c.left : Math.max(0, Math.min(c.left, c.ends - now)));

/** A scene with a clock comes on screen: its own clock goes on, any other gives way to a new one. */
export function clockEnter(s: OfflineState, key: string, seconds: number, now: number): OfflineState {
  const c = s.clock;
  if (c?.key !== key) return { ...s, clock: { key, left: seconds * 1000, ends: now + seconds * 1000 } };
  return c.held ? { ...s, clock: { key, left: c.left, ends: now + c.left } } : s;
}

/** The scene is covered or left: the time does not run while nobody sees it. */
export function clockHold(s: OfflineState, key: string, now: number): OfflineState {
  const c = s.clock;
  return c?.key === key && c.ends !== null ? { ...s, clock: { key, left: clockLeft(c, now), ends: null, held: true } } : s;
}

export function clockAway(s: OfflineState, now: number): OfflineState {
  const c = s.clock;
  return c && c.ends !== null && c.away === undefined ? { ...s, clock: { ...c, away: now } } : s;
}

/** After a long absence the clock stands where the table last saw it. */
export function clockBack(s: OfflineState, now: number): OfflineState {
  const c = s.clock;
  if (!c || c.away === undefined) return s;
  const { away, ...clock } = c;
  return { ...s, clock: clock.ends === null || now - away < AWAY_MS ? clock : { key: c.key, left: clockLeft(c, away), ends: null } };
}

/** «Пауза» and «Далі». */
export function clockToggle(s: OfflineState, now: number): OfflineState {
  const c = s.clock;
  if (!c) return s;
  return { ...s, clock: { key: c.key, left: clockLeft(c, now), ends: c.ends === null ? now + c.left : null } };
}

/** «+1 хв»: after the end it starts the clock again. */
export function clockAdd(s: OfflineState, now: number): OfflineState {
  const c = s.clock;
  if (!c) return s;
  const before = clockLeft(c, now);
  const left = Math.min(CLOCK_MAX, before + 60_000);
  return { ...s, clock: { key: c.key, left, ends: c.ends !== null || before === 0 ? now + left : null } };
}

/* ─────────────────────────── Reload (§2.14) ─────────────────────────── */

/**
 * Where a saved state resumes:
 * - deal, card open → A′ of that player;
 * - turn cover → the same cover; private → A′ (nothing committed); public → the public card;
 * - everything else (the vote, the lot, a player named to go out) stands as it was.
 */
export function resume(s: OfflineState): OfflineState {
  if (s.game.phase === 'deal' && s.dealView === 'open') return { ...s, dealView: 'hidden' };
  if (s.game.phase === 'turn' && s.turnView === 'private') return { ...s, turnView: 'hidden' };
  return s;
}
