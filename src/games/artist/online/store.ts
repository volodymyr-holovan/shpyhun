/**
 * «Зайвий художник» online for the screens: the generic net store plus this game's view and actions.
 * Loaded only when the player chooses online play.
 */
import { computed, effect, signal, type ReadonlySignal } from '@preact/signals';
import { createNetStore, type NetStore, type NetStoreOptions } from '../../../core/net/store';
import { shellFor, stepped } from '../../../core/net/shell';
import type { OnlineShell } from '../../../core/screens/online/Shared';
import { t } from '../../../core/i18n';
import { autoLaps, autoOdd, clampOdd, createGame, type Game } from '../logic/engine';
import type { Points } from '../../../core/logic/line';
import { allThemes, themesOn } from '../logic/themes';
import { deckOf, played, setup } from '../state/store';
import { themesSaid } from '../screens/Setup';
import { artistRules, EMPTY_ROOM, nameOf, ONLINE_MAX, ONLINE_MIN, packLine, parseArtistRoom, phaseOf, roomKind, viewFor, withLine, type ArtistRoom, type ArtistSettings, type ArtistView } from './logic';

export interface ArtistOnline {
  net: NetStore<ArtistRoom>;
  shell: OnlineShell<ArtistRoom>;
  /** What this phone may show; its own line is there before the room has heard of it. */
  view: ReadonlySignal<ArtistView | null>;
  /** This phone's line is on its way: nothing else can be done to the drawing yet. */
  sending: ReadonlySignal<boolean>;
  /** The admin can deal: 3–12 people on the line, in the lobby or at the end of a round. */
  canDeal: ReadonlySignal<boolean>;
  pushSettings(): void;
  deal(): void;
  ready(): void;
  /** Another look at the own card. */
  check(): void;
  line(line: Points): void;
  vote(seat: number): void;
  /* The admin's. */
  start(): void;
  skip(): void;
  finish(): void;
  /** «Стерти попередню лінію». */
  back(): void;
  /** Opens the ballot, or another one after a tie. */
  ballot(): void;
  count(): void;
  /** «Ще поговоримо», from the ballot or its count. */
  talk(): void;
  openOdd(): void;
  openWord(): void;
  toLobby(): void;
}

/** This phone's setup as the room's settings. */
export function settingsFromSetup(): ArtistSettings {
  const { odd, laps, off } = setup.value;
  return { odd, laps, ...themesSaid(off) };
}

/** A line the room neither took nor refused is given back to the hand after this long. */
const LINE_LOST_MS = 6000;

let instance: Promise<ArtistOnline> | null = null;

export function openArtistOnline(opts: Partial<NetStoreOptions<ArtistRoom>> = {}): Promise<ArtistOnline> {
  instance ??= build(opts);
  return instance;
}

export async function build(opts: Partial<NetStoreOptions<ArtistRoom>>): Promise<ArtistOnline> {
  const net = await createNetStore<ArtistRoom>({
    gameId: 'artist',
    rules: artistRules,
    parseGame: parseArtistRoom,
    kindOf: roomKind,
    stageOf: (r) => (r.game ? (r.game.phase === 'end' ? 'over' : 'game') : 'lobby'),
    maxMembers: ONLINE_MAX,
    ...opts,
  });
  const act = stepped(net, 'artist');
  const present = computed(() => net.members.value.filter((m) => m.presence !== 'offline').map((m) => m.pid));

  const told = computed(() => {
    const room = net.room.value;
    const me = net.me.value;
    return room && me ? viewFor(room.game, me, net.members.value.map((m) => m.pid), room.members) : null;
  });
  const sent = signal<{ no: number; step: number; line: Points } | null>(null);
  const sending = computed(() => !!sent.value && sent.value.no === told.value?.no && sent.value.step === told.value.step);
  const view = computed(() => (told.value && sending.value ? withLine(told.value, sent.value!.line) : told.value));

  // Every phone remembers what has been drawn at its table, so none of them deals it again.
  let last = '';
  effect(() => {
    const g = net.room.value?.game.game;
    if (!g || g.phase === 'deal' || g.id === last) return;
    last = g.id;
    if (allThemes.value.find((x) => x.id === g.themeId)?.words[g.at] === g.word) played(g);
  });

  const o: ArtistOnline = {
    net,
    shell: shellFor(net, {
      game: 'artist',
      empty: EMPTY_ROOM,
      invite: () => t('artist.online.shareText', { code: net.code.value ?? '' }),
      nameOf,
      opened: () => o.pushSettings(),
    }),
    view,
    sending,
    canDeal: computed(() => {
      const room = net.room.value;
      const phase = room && phaseOf(room.game);
      return net.amAdmin.value && (phase === 'lobby' || phase === 'end') && present.value.length >= ONLINE_MIN && present.value.length <= ONLINE_MAX;
    }),
    pushSettings() {
      if (net.amAdmin.value) net.act('artist:settings', { settings: settingsFromSetup() });
    },
    deal() {
      const room = net.room.value;
      if (!room || !o.canDeal.value) return;
      const settings = settingsFromSetup();
      const n = present.value.length;
      const { game, history } = createGame(
        {
          players: present.value.map((p) => String(room.members.indexOf(p))),
          odd: settings.odd ? clampOdd(settings.odd, n) : autoOdd(n),
          laps: settings.laps || autoLaps(n),
          themes: themesOn(setup.value.off),
        },
        room.game.history,
        net.roomNow(),
        undefined,
        (x) => deckOf(x.id, x.words.length),
      );
      net.act('artist:settings', { settings });
      act('deal', { game: game satisfies Game, history });
    },
    ready: () => act('ready'),
    check: () => net.act('artist:check', {}),
    line(line) {
      const v = told.value;
      if (!v || sending.value) return;
      const mine = { no: v.no, step: v.step, line };
      sent.value = mine;
      act('line', { line: packLine(line) });
      const watch = () =>
        setTimeout(() => {
          if (sent.value !== mine) return;
          if (sending.value && net.unacked('artist:line')) watch();
          else sent.value = null;
        }, LINE_LOST_MS);
      watch();
    },
    vote: (seat) => act('vote', { seat }),
    start: () => act('start'),
    skip: () => act('skip'),
    finish: () => act('finish'),
    back: () => act('back'),
    ballot: () => act('ballot'),
    count: () => act('count'),
    talk: () => act('talk'),
    openOdd: () => act('odd'),
    openWord: () => act('word'),
    toLobby: () => act('lobby'),
  };
  return o;
}
