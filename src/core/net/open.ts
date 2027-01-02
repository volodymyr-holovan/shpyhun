/**
 * A new room under a code that nobody plays under. There is no server that hands codes out, so the room is
 * opened at once and asks (`knock`, ./session.ts); where a room answers, it moves to a code one longer before
 * anybody has come in. So the codes grow by themselves when very many play at the same time, and stay short
 * otherwise. Longer codes do for the rest of this visit.
 */
import { CODE_LENGTH, CODE_MAX, newCode } from '../logic/room-code';
import type { NetStore } from './store';

let length = CODE_LENGTH;

/** `opened`: what the game says to its new room, again if it moves. */
export async function openRoom<G>(net: Pick<NetStore<G>, 'create'>, empty: G, opened: () => void): Promise<string> {
  const code = newCode(length);
  await net.create(code, empty, () => {
    length = Math.min(CODE_MAX, length + 1);
    void openRoom(net, empty, opened);
  });
  opened();
  return code;
}
