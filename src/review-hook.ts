/**
 * What the page for the German review (docs/concepts/24-german.md, review/) may ask of the app that runs in
 * its frame. Exists only in builds with REVIEW=1.
 */
import { correctContent, review, reword } from './core/i18n';
import { readCode } from './core/logic/room-code';
import { liveRoom } from './core/state/join';
import { layersOpen, navigate, resetTo, route, systemBack } from './core/ui/nav';
import { GAMES, START_ROUTE } from './games/registry';
import { openRoomLink } from './room-link';

export interface Hook {
  review: typeof review;
  reword: typeof reword;
  correctContent: typeof correctContent;
  /** The name of the screen in front. */
  screen(): string;
  open(name: string): void;
  menu(): void;
  back(): boolean;
  layersOpen(): boolean;
  /** The room this phone is in. */
  room(): { game: string; code: string | null } | null;
  join(game: string, code: string): Promise<void>;
  load(): Promise<unknown>;
}

export function offer(): void {
  const hook: Hook = {
    review,
    reword,
    correctContent,
    screen: () => route.value.name,
    open: (name) => navigate({ name } as Parameters<typeof navigate>[0]),
    menu: () => resetTo(START_ROUTE),
    back: systemBack,
    layersOpen,
    room: () => {
      const live = liveRoom();
      return live && { game: live.game, code: readCode(live.room.code.value ?? '') };
    },
    join: (game, code) => openRoomLink({ game, code }),
    load: () => Promise.all(GAMES.map((g) => g.load())),
  };
  const w = window as unknown as { __hook?: Hook; __offered?: (h: Hook) => void };
  w.__hook = hook;
  w.__offered?.(hook);
}
