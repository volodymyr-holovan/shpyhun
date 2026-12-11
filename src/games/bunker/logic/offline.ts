/**
 * «Бункер» offline state (`bunker:game`, docs/concepts/09-bunker.md §2.4–§2.14, §4.2): the shared
 * game plus the one-phone fields (names, deal progress, the turn sub-state, public re-check counters),
 * the pure steps of the deal and the turn, and the resume rules of the reload table (§2.14).
 *
 * The dossier on screen is a view state, persisted with an immediate flush, so a reload never shows
 * a private dossier: an open one resumes hidden (A′), and a committed turn only ever on its public card.
 */
import { endTurn, leave, reveal, revealsDue, settle, startCircle, startGame, type BunkerGame } from './engine';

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
  /** Hands typed on the open vote so far (aligned with `game.vote.cand`); a draft until recorded. */
  hands?: number[];
}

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
 * «Далі: № 04» / «До обговорення» from the public card (round 1: straight from the card), or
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

/* ─────────────────────────── Reload (§2.14) ─────────────────────────── */

/**
 * Where a saved state resumes:
 * - deal, card open → A′ of that player;
 * - turn cover → the same cover; private → A′ (nothing committed); public → the public card;
 * - vote counts and the lot are part of the game and stay;
 * - the undo window commits if its deadline has passed, otherwise it keeps the remaining time.
 */
export function resume(s: OfflineState, now: number): OfflineState {
  let next = s;
  if (s.game.phase === 'deal' && s.dealView === 'open') next = { ...next, dealView: 'hidden' };
  if (s.game.phase === 'turn' && s.turnView === 'private') next = { ...next, turnView: 'hidden' };
  const game = settle(next.game, now);
  return game === next.game ? next : { ...next, game };
}
