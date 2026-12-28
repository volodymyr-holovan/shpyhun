/**
 * Dev tools only: a room that stands still, for the layout sweep (scripts/layout-sweep.mjs). Nothing in
 * the app imports this file.
 */
import { signal } from '@preact/signals';
import type { OnlineShell } from '../screens/online/Shared';
import type { Member, NetStore } from './store';
import type { Pid } from './types';

export interface StillRoom<G> {
  game: G;
  /** The first member is the creator. */
  roster: readonly Pid[];
  me: Pid;
  admin: Pid;
  /** What is wrong with the connection. */
  line?: 'lost' | 'host';
  /** By index: people whose phone is not quite there. */
  presence?: Record<number, Member['presence']>;
}

export const STILL_NOW = 1_700_000_000_000;

export const stillPid = (i: number): Pid => (i + 1).toString(16).padStart(2, '0').repeat(32);

export function stillNet<G>(o: StillRoom<G>): NetStore<G> {
  const members: Member[] = o.roster.map((pid, i) => ({ pid, presence: o.presence?.[i] ?? 'online', host: pid === o.admin, admin: pid === o.admin, acting: false, me: pid === o.me }));
  const noop = () => {};
  const mine = o.me === o.admin;
  return {
    phase: signal('joined'),
    error: signal(null),
    code: signal('A7K3M'),
    me: signal(o.me),
    room: signal({ members: o.roster, game: o.game }),
    members: signal(members),
    amHost: signal(mine),
    amAdmin: signal(mine),
    canTransfer: signal(mine),
    status: signal({ open: 3, total: 3, lost: o.line === 'lost', host: o.line === 'host' ? 'waiting' : 'ok', clockIssue: false }),
    notices: signal([]),
    profileName: signal(''),
    asking: signal(false),
    returning: signal(false),
    resumable: signal(null),
    strayed: signal(null),
    files: signal(new Map()),
    // A clock that runs would never come to rest for the screenshot.
    roomNow: () => STILL_NOW,
    unacked: () => false,
    dismiss: noop,
    act: noop,
    leave: async () => {},
  } as unknown as NetStore<G>;
}

export const stillShell = <G,>(net: NetStore<G>, game: string, nameOf: (pid: Pid) => string): OnlineShell<G> => ({
  net,
  game,
  invite: () => '',
  nameOf,
  setName: () => {},
  createRoom: async () => '',
  joinRoom: async () => true,
});
