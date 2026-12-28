/**
 * Opening a room link: take it off the address bar, check it, and lead to the game's join screen
 * with the code filled in. It never joins by itself, and asks before leaving anything unfinished.
 */
import { batch } from '@preact/signals';
import { formatCode, readCode } from './core/logic/room-code';
import { parseRoomLink, type RoomLink } from './core/platform/link';
import { dropEntry, navigate, resetTo, route } from './core/ui/nav';
import { joinAsk, joinCode, linkError, liveRoom } from './core/state/join';
import { dropped, type Dropped } from './core/state/dropped';
import { toast } from './core/ui/components';
import { t, type TextKey } from './core/i18n';
import { GAMES } from './games/registry';
import type { GameDefinition } from './games/types';

/** Read the fragment once and strip it from the address bar and the history entry. */
export function takeRoomLink(): RoomLink | null {
  const link = parseRoomLink(location.hash);
  if (link) history.replaceState(history.state, '', location.pathname + location.search);
  return link;
}

/**
 * A guest with a slow network: the game and its room are fetched side by side while the app starts, not
 * one after another once the screen asks for them.
 */
export function fetchRoom(link: RoomLink): void {
  const game = GAMES.find((g) => g.id === link.game);
  if (!game?.online) return;
  void game.load();
  // The screen says what is wrong when it does not come.
  void game.fetchOnline().catch(() => {});
}

/** A link opened over the running app (the installed web app, a pasted address): same handling. */
export function watchRoomLinks(): void {
  window.addEventListener('hashchange', () => {
    const link = takeRoomLink();
    // The browser added a history entry for the link: step off it first.
    if (link) void dropEntry().then(() => openRoomLink(link));
  });
}

export async function openRoomLink(link: RoomLink): Promise<void> {
  linkError.value = null;
  const game = GAMES.find((g) => g.id === link.game);
  // An unknown game, or one this build does not play online.
  if (!game?.online) return fail('core.online.errors.notFound');

  const live = liveRoom();
  if (live && link.code && live.game === game.id && readCode(live.room.code.value ?? '') === link.code) {
    if (route.value.name !== game.online.name) open(game, null);
    return; // already in this room
  }
  const busy = unfinished(game, link.code);
  // A damaged link is no reason to leave anything.
  if (busy && !link.code) return fail('core.online.errors.badCode');
  if (!busy) return open(game, link);

  joinAsk.value = {
    title: busy.game.titleKey,
    room: busy.room,
    join: () => {
      joinAsk.value = null;
      void (live ? live.room.leave().catch(() => {}) : Promise.resolve()).then(() => open(game, link));
    },
    stay: () => {
      joinAsk.value = null;
      // Over a running game nothing moves; from the start screen, go to what was unfinished.
      if (route.value.name === 'menu') {
        if (busy.room && busy.game.online) open(busy.game, null);
        else navigate(busy.game.home);
      }
    },
  };
}

function open(game: GameDefinition, link: RoomLink | null, go = false): void {
  batch(() => {
    joinCode.value = link && { code: link.code, go };
    resetTo(game.home);
    navigate(game.online!);
  });
}

function fail(why: TextKey): void {
  if (route.value.name === 'menu') linkError.value = why;
  else toast(t(why));
}

/** The code typed in one game's entry opened another game's room: go to that game and join there. */
export function openOtherGame(id: string, code: string): boolean {
  const game = GAMES.find((g) => g.id === id);
  if (!game?.online) return false;
  toast(t('core.online.otherGame', { game: t(game.titleKey) }));
  open(game, { game: id, code }, true);
  return true;
}

/** The name of a game that is played in rooms, or null. */
export function roomGameTitle(id: string): TextKey | null {
  const game = GAMES.find((g) => g.id === id);
  return game?.online ? game.titleKey : null;
}

/** «Повернутися» on the menu: straight back into the room, without the join screen's questions. */
export function returnToRoom(d: Dropped): void {
  const game = GAMES.find((g) => g.id === d.game);
  if (game?.online) open(game, { game: d.game, code: d.code }, true);
}

/** What joining would leave behind: a room this phone is in, a room it can return to, or a game on this phone. */
function unfinished(target: GameDefinition, code: string | null): { game: GameDefinition; room: string | null } | null {
  const live = liveRoom();
  const liveGame = live && GAMES.find((g) => g.id === live.game);
  if (liveGame) return { game: liveGame, room: live.room.code.value ?? '' };
  const saved = dropped.value;
  const savedGame = saved && !saved.left && GAMES.find((g) => g.id === saved.game);
  if (savedGame && savedGame.online && !(savedGame === target && saved.code === code)) return { game: savedGame, room: formatCode(saved.code) };
  const offline = GAMES.find((g) => g.hasUnfinished());
  return offline ? { game: offline, room: null } : null;
}
