/**
 * The state of opening a room link (src/room-link.ts), shared with the screens: the code handed to
 * the join screen, the question before anything unfinished is left, the error on the menu, and the
 * rooms this phone is in now. No online code here: the offline path imports this.
 */
import { signal, type ReadonlySignal } from '@preact/signals';
import type { TextKey } from '../i18n';

/**
 * A code for the join screen to take over (null code: the link was damaged). It clears this. `go`: the
 * player has already tapped «Приєднатися», in another game's entry; there is nothing more to ask.
 */
export const joinCode = signal<{ code: string | null; go?: boolean } | null>(null);

/** Why a link opened no join screen; shown on the menu until closed. */
export const linkError = signal<TextKey | null>(null);

export interface JoinAsk {
  /** The unfinished game's name key. */
  title: TextKey;
  /** The room this phone is still in, formatted; null for an unfinished game on this phone. */
  room: string | null;
  join(): void;
  stay(): void;
}

/** «Приєднатися до кімнати?» while something unfinished waits. */
export const joinAsk = signal<JoinAsk | null>(null);

/** What a game's net store tells about its room (structural: no import of src/core/net). */
export interface LiveRoom {
  phase: ReadonlySignal<'idle' | 'searching' | 'joined' | 'failed'>;
  /** As it is shown: «A7K3M». */
  code: ReadonlySignal<string | null>;
  leave(): Promise<void>;
}

const rooms = new Map<string, LiveRoom>();

/** Each game's online chunk registers its store once, when it loads. */
export function trackRoom(game: string, room: LiveRoom): void {
  rooms.set(game, room);
}

/** The room this phone is in right now, if any. */
export function liveRoom(): { game: string; room: LiveRoom } | null {
  for (const [game, room] of rooms) if (room.phase.value === 'joined' || room.phase.value === 'searching') return { game, room };
  return null;
}
