/**
 * The game menu: the app's start screen. One field of colour per game, two or three to a row and edge to
 * edge, each with the whole of the game's own picture (GameDefinition.tile); the app-wide notices (update,
 * storage) stand above them.
 * With more games than fit a screen the page of games takes its place (docs/concepts/17-many-games.md).
 */
import type { ComponentType } from 'preact';
import { useEffect } from 'preact/hooks';
import { signal } from '@preact/signals';
import { GAMES, gamesHere, playable, wakeAll } from '../../games/registry';
import type { GameDefinition } from '../../games/types';
import { navigate, route } from '../ui/nav';
import { Button, IconButton, Screen, toast } from '../ui/components';
import { Icon } from '../ui/icons';
import { storageIssue } from '../state/data';
import { linkError, liveRoom } from '../state/join';
import { dropped, hushDropped, hushed } from '../state/dropped';
import { formatCode } from '../logic/room-code';
import { returnToRoom, roomGameTitle } from '../../room-link';
import { shareText } from '../platform/platform';
import { PUBLIC_ADDRESS } from '../platform/address';
import { t, tn } from '../i18n';
import { LANGUAGES, READY, STUBS, type Language } from '../../i18n/languages';
import { flood } from '../ui/flood';
import { speak } from '../ui/language';
import { TwoDevices } from '../ui/home';
import { FIELDS_MAX } from '../logic/shelf';
import { lazyScreens } from '../ui/lazy-game';

export const gamesPage = lazyScreens('menu', () => import('./Games'));
/** A backup and a reset are about every game, so they come with it. */
export const settingsPage = lazyScreens('settings', async () => (await Promise.all([import('./Settings'), wakeAll()]))[0]);

/** The patch notes: after an update from the menu, later from the settings. */
export const newsPage = lazyScreens('news', () => import('../news/News'));
/** The line about them, while there is something new to tell; main.tsx fetches it before the menu is drawn. */
export const newsStrip: { view: ComponentType | null } = { view: null };
export const News = () => newsStrip.view && <newsStrip.view />;

/** The plain address, for someone who has no app yet. */
export function shareApp(): void {
  void shareText(t('core.menu.gamesLabel'), `${t('core.menu.shareText')}\n${PUBLIC_ADDRESS}`).then((r) => {
    if (r === 'copied') toast(t('core.menu.shareCopied'));
  });
}

/** The game this phone fell out of goes on (concept 07 §18.4): one tap back. */
function WayBack() {
  const d = dropped.value;
  const title = d && roomGameTitle(d.game);
  // In a room already (the menu opened over it): the game's own field leads back.
  if (!d || !title || d.code === hushed.value || liveRoom()) return null;
  const values = { game: t(title), code: formatCode(d.code) };
  return (
    <div class="notice notice--back">
      <p>{d.stage === 'lobby' ? t('core.online.droppedLobby', values) : t('core.online.dropped', values)}</p>
      <Button kind="primary" onClick={() => returnToRoom(d)}>
        {t('core.online.droppedBack')}
      </Button>
      <button type="button" class="notice__close" aria-label={t('core.menu.close')} onClick={hushDropped}>
        <Icon name="close" size={18} />
      </button>
    </div>
  );
}

/** The games in a language that has some: the phone's own ones first, in the order it names them. */
function otherLanguages(): Language[] {
  const wanted = (navigator.languages ?? []).map((l) => l.slice(0, 2));
  const at = (l: Language) => wanted.indexOf(l) + 1 || 99;
  return READY.filter((l) => !STUBS.includes(l)).sort((a, b) => at(a) - at(b));
}

/** A language without a game of its own (STUBS) is no dead end: one tap leads to one that has them. */
function NoGames() {
  if (GAMES.some(playable)) return null;
  return (
    <div class="notice notice--speak">
      <p>{t('core.menu.noGames')}</p>
      <div class="pair">
        {otherLanguages().map((l, i) => (
          <Button key={l} kind={i ? undefined : 'primary'} onClick={() => speak(l)}>
            <span lang={l}>{LANGUAGES[l]}</span>
          </Button>
        ))}
      </div>
    </div>
  );
}

/** What only the installed app has to say (an Android update); main.tsx puts it here before the menu is drawn. */
export const shellNotice: { view: ComponentType | null } = { view: null };

/** App-wide notices: a language without games, the way back to a room, an Android update, a room link that failed, storage trouble. */
export function Notices() {
  const issue = storageIssue.value;
  const badLink = linkError.value;
  return (
    <>
      <NoGames />
      <WayBack />
      {badLink && (
        <div class="notice" role="alert">
          <p>{t(badLink)}</p>
          <button type="button" class="notice__close" aria-label={t('core.menu.close')} onClick={() => (linkError.value = null)}>
            <Icon name="close" size={18} />
          </button>
        </div>
      )}
      {shellNotice.view && <shellNotice.view />}
      {issue !== 'none' && (
        <div class="notice">
          <p>{issue === 'unavailable' ? t('core.menu.storageUnavailable') : issue === 'quota' ? t('core.menu.storageQuota') : t('core.menu.storageCorrupt')}</p>
          <button type="button" class="notice__close" aria-label={t('core.menu.close')} onClick={() => (storageIssue.value = 'none')}>
            <Icon name="close" size={18} />
          </button>
        </div>
      )}
    </>
  );
}

const roomSheet = signal<ComponentType<{ open: boolean; onClose: () => void }> | null>(null);

/** «Кімната»: into a room by its code, whatever is played there, and back into the one this phone was in. */
function RoomButton() {
  return (
    <button type="button" class="menu__room" aria-haspopup="dialog" onClick={openRoomSheet}>
      <TwoDevices />
      {t('core.online.room')}
    </button>
  );
}
const roomOpen = signal(false);
function openRoomSheet(): void {
  roomOpen.value = true;
  if (!roomSheet.peek()) void import('./RoomSheet').then((m) => (roomSheet.value = m.RoomSheet)).catch(() => ((roomOpen.value = false), toast(t('core.online.loadFailed'))));
}
/** Its sheet, outside the paper of the top. */
export function RoomDoor() {
  const View = roomSheet.value;
  // A game opened by a second finger takes the menu away: the sheet must not wait for its return.
  useEffect(() => () => void (roomOpen.value = false), []);
  return View && <View open={roomOpen.value} onClose={() => (roomOpen.value = false)} />;
}

/** The app's own buttons, beside the search. */
export function MenuTools() {
  return (
    <>
      <RoomButton />
      {PUBLIC_ADDRESS && <IconButton icon="share" label={t('core.menu.share')} class="menu__share" onClick={shareApp} />}
      <IconButton icon="sliders" label={t('core.menu.settings')} class="menu__settings" onClick={() => navigate({ name: 'settings' })} />
    </>
  );
}

/** The page of games comes over the menu only, not over a game that was opened while it was being fetched. */
async function find(): Promise<void> {
  const start = route.value;
  await gamesPage.load();
  if (route.value === start) navigate({ name: 'games' });
}

/** Looks like the field that it leads to, and stands where that one will stand. */
function FindField() {
  return (
    <button type="button" class="search menu__find" aria-label={t('core.menu.find')} onClick={find}>
      <Icon name="search" class="search__icon" />
      <span class="search__input">{t('core.menu.findShort')}</span>
    </button>
  );
}

/** A game that is not there yet in the language in use: seen, but not opened. */
export const ComingField = ({ g, low }: { g: GameDefinition; low?: boolean }) => (
  <div class={`game-tile game-tile--${g.id} is-coming${low ? ' game-tile--low' : ''}`} role="group" aria-label={`${t(g.titleKey)}. ${t('core.menu.coming')}`}>
    <span class="game-tile__art" aria-hidden="true">
      {g.tile()}
    </span>
    <span class="game-tile__name" aria-hidden="true">
      {t(g.titleKey)}
    </span>
    <span class="game-tile__coming" aria-hidden="true">
      {t('core.menu.coming')}
    </span>
  </div>
);

export function MenuScreen() {
  const games = gamesHere();
  if (games.length > FIELDS_MAX) return gamesPage.render({ name: 'games' });

  return (
    <Screen name="menu">
      <div class="menu">
        <header class="games-top">
          <div class="games-top__row">
            <FindField />
            <MenuTools />
          </div>
        </header>
        <RoomDoor />
        <News />
        {/* Empty unless something is wrong or new. */}
        <div class="menu__notices">
          <Notices />
        </div>
        <nav class="menu__games" aria-label={t('core.menu.gamesLabel')} style={{ '--rows-2': Math.ceil(games.length / 2), '--rows-3': Math.ceil(games.length / 3) }}>
          {games.map((g) => {
            const [min, max] = g.players;
            if (!playable(g)) return <ComingField key={g.id} g={g} />;
            return (
              <button
                type="button"
                key={g.id}
                class={`game-tile game-tile--${g.id}`}
                aria-label={`${t(g.titleKey)}. ${g.hasUnfinished() ? `${t('core.menu.unfinished')}.` : t(g.descriptionKey)}`}
                onClick={(e) => {
                  const field = e.currentTarget as HTMLElement;
                  void flood(field, async () => g.load?.(), () => navigate(g.home));
                }}
              >
                <span class="game-tile__art" aria-hidden="true">
                  {g.tile()}
                </span>
                <span class="game-tile__name" aria-hidden="true">
                  {t(g.titleKey)}
                </span>
                {g.hasUnfinished() ? (
                  <span class="game-tile__unfinished" aria-hidden="true">
                    {t('core.menu.unfinished')}
                  </span>
                ) : (
                  <span class="game-tile__players" aria-hidden="true">
                    {t('core.menu.playersRange', { min, max, noun: tn('core.units.player', max, { bare: true }) })}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </Screen>
  );
}
