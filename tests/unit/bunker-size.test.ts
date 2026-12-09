/**
 * «Бункер» online size budget (docs/concepts/09-bunker.md §3.6): the largest possible room — 16
 * players, every text at its cap in two-byte letters, every key filled — encoded through the real
 * `encodeMsg` must stay ≤ 19,000 UTF-8 bytes (the wire cap is MAX_BODY_BYTES = 21,000).
 *
 * The game part is the real `BunkerGame` (§4.2). The room wrapper is stage 4 (`online/logic.ts`);
 * until it exists, this test mirrors §3.5 with the compaction the measurement forced: §3.5 as written
 * (names, ready and ballots keyed by 64-hex pids, history as texts) measures about 23.6 KB, over the
 * 21,000-byte wire cap. Compacted — names, ready and ballots by seat index once seated, history as
 * 8-hex keys (deal.historyKey) — it fits. Stage 4 must adopt this shape (or an equally small one).
 */
import { describe, expect, it } from 'vitest';
import { encodeMsg, MAX_BODY_BYTES } from '../../src/core/net/protocol';
import type { RoomState, View } from '../../src/core/net/types';
import { CAPS } from '../../src/games/bunker/content/lint';
import type { BunkerGame } from '../../src/games/bunker/logic/engine';
import { exclusionPlan, FEATURES_TOTAL, MAX_PLAYERS, THREATS } from '../../src/games/bunker/logic/rules';
import { NAME_MAX } from '../../src/core/state/roster';

/** §3.5, compacted: per-seat arrays instead of pid-keyed maps once the game is dealt. */
interface BunkerRoom {
  v: 1;
  settings: { plan: 'quick' | 'full'; vote: 'secret' | 'open'; speech: number; discussion: number; modules: string[] } | null;
  /** By seat once dealt (in the lobby: in join order of `seats`). */
  names: string[];
  seats: string[];
  game: BunkerGame | null;
  /** Seats that have looked at their dossier. */
  ready: number[];
  /** Open vote only: target seat per voter seat (−1 = none yet). */
  ballots: number[] | null;
  speaking: { done: boolean } | null;
  /** historyKey values. */
  history: { games: { cat: string; feat: string[] }[] };
}

const W = 'Ж'; // two bytes in UTF-8
const txt = (n: number) => W.repeat(n);
const pid = (i: number) => i.toString(16).padStart(2, '0').repeat(32);
const BUDGET = 19_000;

function worstGame(): BunkerGame {
  const n = MAX_PLAYERS;
  const bodyLine = `Чоловік · 80 років · ${txt(CAPS.body)}`;
  return {
    v: 1,
    n,
    places: 8,
    plan: exclusionPlan(n, 5),
    cat: { title: txt(CAPS.catTitle), text: txt(CAPS.catText), years: 99 },
    feat: Array.from({ length: FEATURES_TOTAL }, () => txt(CAPS.feature)),
    featShown: 5,
    threat: Array.from({ length: THREATS }, () => txt(CAPS.threat)),
    sex: Array.from({ length: n }, (_, i) => (i % 2 ? 'm' : 'f')),
    d: Array.from({ length: n }, () => [txt(CAPS.trait), bodyLine, txt(CAPS.trait), txt(CAPS.trait), txt(CAPS.trait), txt(CAPS.trait)]),
    shown: Array.from({ length: n }, () => [5, 5, 5, 5, 5, 5]),
    out: Array.from({ length: n }, (_, i) => (i < 7 ? { r: 5, why: 'vote' as const } : null)),
    round: 5,
    starter: 15,
    turn: 15,
    phase: 'excluded',
    vote: {
      k: 1,
      cand: [8, 9, 10, 11, 12, 13, 14, 15],
      tally: [16, 16, 16, 16, 16, 16, 16, 16],
      tie: [8, 9, 10, 11, 12, 13, 14, 15],
      lot: 15,
      pending: { seat: 15, until: 1_765_000_000_000 },
    },
    finale: null,
  };
}

function worstRoom(): BunkerRoom {
  const seats = Array.from({ length: MAX_PLAYERS }, (_, i) => pid(i + 1));
  return {
    v: 1,
    settings: { plan: 'full', vote: 'secret', speech: 60, discussion: 180, modules: ['adult'] },
    names: seats.map(() => txt(NAME_MAX)),
    seats,
    game: worstGame(),
    ready: seats.map((_, i) => i),
    ballots: seats.map((_, i) => (i + 1) % MAX_PLAYERS),
    speaking: { done: false },
    history: { games: Array.from({ length: 3 }, () => ({ cat: 'ffffffff', feat: Array.from({ length: FEATURES_TOTAL }, () => 'ffffffff') })) },
  };
}

describe('online snapshot size', () => {
  it('the largest 16-player room encodes within 19,000 bytes', () => {
    const room = worstRoom();
    const members = room.seats;
    const state: RoomState<BunkerRoom> = {
      roomId: 'f'.repeat(64),
      creator: members[0]!,
      epoch: 999_999,
      rev: 9_999_999,
      host: members[0]!,
      members,
      kicked: Array.from({ length: 4 }, (_, i) => pid(200 + i)),
      open: false,
      kg: 999,
      admin: Array.from({ length: 8 }, (_, i) => ({ n: i, to: members[i]!, sig: 'a'.repeat(128) })),
      acks: Object.fromEntries(members.map((p) => [p, 99_999])),
      lostHost: members[1]!,
      game: room,
    };
    const view: View = { succ: members.slice(1), ages: Object.fromEntries(members.map((p) => [p, 999_999])), stable: 9_999_999 };
    const body = encodeMsg({ t: 'snap', from: members[0]!, ep: 999_999, rev: 9_999_999, hostNow: 1_765_000_000_000, state, view });
    expect(body).not.toBeNull();
    const bytes = body!.length;
    expect(bytes).toBeLessThanOrEqual(BUDGET);
    expect(BUDGET).toBeLessThan(MAX_BODY_BYTES);
  });

  it('a game alone stays well under half the budget', () => {
    const bytes = new TextEncoder().encode(JSON.stringify(worstGame())).length;
    expect(bytes).toBeLessThan(BUDGET / 2);
  });
});
