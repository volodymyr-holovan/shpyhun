/** What every game with a `step` in its room does the same way: the doors, the name, the actions. */
import { newCode } from '../logic/room-code';
import type { OnlineShell } from '../screens/online/Shared';
import type { NetStore } from './store';
import type { Pid } from './types';

export interface ShellOptions<G> {
  game: string;
  empty: G;
  invite: () => string;
  nameOf: (game: G, pid: Pid, roster: readonly Pid[]) => string;
  /** The room is there and this phone is its admin: the first settings. */
  opened: () => void;
}

/** The entry's create and join, and the name under which this phone is known in the room. */
export function shellFor<G>(net: NetStore<G>, o: ShellOptions<G>): OnlineShell<G> {
  const sendName = () => {
    if (net.profileName.value) net.act(`${o.game}:name`, { name: net.profileName.value });
  };
  return {
    net,
    game: o.game,
    invite: o.invite,
    nameOf: (pid) => (net.room.value ? o.nameOf(net.room.value.game, pid, net.room.value.members) : ''),
    setName(name) {
      const was = net.profileName.value;
      net.setProfileName(name);
      // An empty one too: it takes the old name back. The same one again says nothing.
      if (net.room.value && net.profileName.value !== was) net.act(`${o.game}:name`, { name: net.profileName.value });
    },
    async createRoom() {
      const code = newCode();
      await net.create(code, o.empty);
      o.opened();
      sendName();
      return code;
    },
    async joinRoom(code) {
      const ok = await net.join(code);
      if (ok) sendName();
      return ok;
    },
  };
}

/** Game actions carry the step they were made at: a late one never acts on the next scene. */
export const stepped =
  <G extends { step: number }>(net: NetStore<G>, game: string) =>
  (kind: string, data: Record<string, unknown> = {}, file?: string): void => {
    const room = net.room.value;
    if (room) net.act(`${game}:${kind}`, { step: room.game.step, ...data }, file);
  };
