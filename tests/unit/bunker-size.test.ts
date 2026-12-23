/**
 * «Бункер» online size budget (docs/concepts/09-bunker.md §3.6): the largest possible room — 16
 * players, every text at its cap in two-byte letters, every key filled — as the real `BunkerRoom`
 * through the real `encodeMsg` must stay ≤ 19,000 UTF-8 bytes, and with an admin chain of 15 under the
 * wire cap (MAX_BODY_BYTES = 21,000). The room is compact for this: players are indexes into the member list,
 * ballots and readiness go by seat, history is short keys, a string per game.
 */
import { describe, expect, it } from 'vitest';
import { encodeMsg, MAX_BODY_BYTES } from '../../src/core/net/protocol';
import type { RoomState, View } from '../../src/core/net/types';
import { CAPS } from '../../src/games/bunker/content/lint';
import type { BunkerGame } from '../../src/games/bunker/logic/engine';
import { exclusionPlan, FEATURES_TOTAL, MAX_PLAYERS, THREATS } from '../../src/games/bunker/logic/rules';
import { NAME_MAX } from '../../src/core/state/roster';
import { USED_MAX } from '../../src/games/bunker/logic/deal';
import { HISTORY_GAMES } from '../../src/games/bunker/logic/persist';
import { MODULES_MAX, parseBunkerRoom, ROOM_TAG, type BunkerRoom } from '../../src/games/bunker/online/logic';

const W = 'Ж'; // two bytes in UTF-8
const txt = (n: number) => W.repeat(n);
const pid = (i: number) => i.toString(16).padStart(2, '0').repeat(32);
const BUDGET = 19_000;

function worstGame(): BunkerGame {
  const n = MAX_PLAYERS;
  const bodyLine = `Чоловік, 80 років, ${txt(CAPS.body)}`;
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
      pending: { seat: 15 },
    },
    finale: null,
  };
}

/** `left`: seated players who left and whose places in the room were taken by newcomers. */
function worstRoom(left = 0): BunkerRoom {
  const seats = Array.from({ length: MAX_PLAYERS }, (_, i) => i);
  return {
    g: ROOM_TAG,
    v: 1,
    no: 999,
    step: 999_999,
    settings: { plan: 'quick', vote: 'secret', speech: 60, discussion: 180, modules: txt(MODULES_MAX) },
    names: Array.from({ length: MAX_PLAYERS + left }, () => txt(NAME_MAX)),
    seats,
    game: worstGame(),
    ready: seats,
    ballots: new Array<number>(MAX_PLAYERS).fill(15),
    timer: { total: 180_000, left: 179_999, ends: 1_765_000_000_000 },
    def: 15,
    talk: 3_599_999,
    history: { games: new Array<string>(HISTORY_GAMES).fill('f'.repeat(USED_MAX)) },
  };
}

function snapBytes(left: number, chain: number): number {
  const members = Array.from({ length: MAX_PLAYERS + left }, (_, i) => pid(i + 1));
  const here = members.slice(left);
  const state: RoomState<BunkerRoom> = {
    roomId: 'f'.repeat(64),
    creator: members[0]!,
    epoch: 999_999,
    rev: 9_999_999,
    host: here[0]!,
    members,
    kicked: [...members.slice(0, left), ...Array.from({ length: 4 - left }, (_, i) => pid(200 + i))],
    open: false,
    kg: 999,
    admin: Array.from({ length: chain }, (_, i) => ({ n: i, to: members[i % members.length]!, sig: 'a'.repeat(128) })),
    acks: Object.fromEntries(members.map((p) => [p, 99_999])),
    lostHost: here[1]!,
    game: worstRoom(left),
  };
  const view: View = { succ: here.slice(1), ages: Object.fromEntries(here.map((p) => [p, 999_999])), stable: 9_999_999 };
  const body = encodeMsg({ t: 'snap', from: here[0]!, ep: 999_999, rev: 9_999_999, hostNow: 1_765_000_000_000, state, view });
  expect(body).not.toBeNull();
  return body!.length;
}

describe('online snapshot size', () => {
  it('the largest 16-player room encodes within 19,000 bytes', () => {
    expect(snapBytes(0, 8)).toBeLessThanOrEqual(BUDGET);
    expect(BUDGET).toBeLessThan(MAX_BODY_BYTES);
  });

  it('fits the wire with an admin chain of 15 (the rights handed over 14 times)', () => {
    expect(snapBytes(0, 15)).toBeLessThanOrEqual(MAX_BODY_BYTES - 1_000);
  });

  it('fits the wire too when four seated players were replaced by newcomers', () => {
    expect(snapBytes(4, 15)).toBeLessThanOrEqual(MAX_BODY_BYTES);
  });

  it('the deal intent of the largest table fits too', () => {
    const r = worstRoom();
    const data = { step: r.step, seats: Array.from({ length: MAX_PLAYERS }, (_, i) => pid(i + 1)), game: r.game, history: r.history };
    expect(encodeMsg({ t: 'intent', from: pid(1), intent: { pid: pid(1), seq: 99_999, kind: 'bunker:deal', data } })!.length).toBeLessThan(BUDGET);
  });

  it('the worst texts are ones the parser accepts (the caps here are the real caps)', () => {
    const r = worstRoom();
    expect(parseBunkerRoom({ ...JSON.parse(JSON.stringify(r)), ballots: null })).toMatchObject({ names: r.names, settings: r.settings, game: { d: r.game!.d, cat: r.game!.cat } });
  });

  it('a game alone stays well under half the budget', () => {
    const bytes = new TextEncoder().encode(JSON.stringify(worstGame())).length;
    expect(bytes).toBeLessThan(BUDGET / 2);
  });
});
