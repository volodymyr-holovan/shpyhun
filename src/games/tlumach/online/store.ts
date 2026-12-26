/**
 * Alias online for the screens: the generic net store plus this game's view and actions
 * (docs/concepts/15-online-all.md §4). Loaded only when the player chooses online play.
 *
 * The turn runs here, on the phone of whoever explains (`state/table.ts`), and never waits for the network:
 * the room is told the whole of it now and then. The same copy shows a corrected list at once.
 */
import { computed, effect, signal, type ReadonlySignal } from '@preact/signals';
import { createNetStore, type NetStore, type NetStoreOptions } from '../../../core/net/store';
import { shellFor, stepped } from '../../../core/net/shell';
import type { OnlineShell } from '../../../core/screens/online/Shared';
import { randInt, shuffle } from '../../../core/logic/random';
import { screenCaptured } from '../../../core/platform/platform';
import { toast } from '../../../core/ui/components';
import { t } from '../../../core/i18n';
import { cover, createGame, mark, rematch, takeLast, teamNow, type Config, type Game, type Turn } from '../logic/engine';
import { redrawNames, renameTeam, resizeTeams } from '../logic/names';
import { dealSquads, MIN_SQUAD } from '../logic/squads';
import { fillHat, hatFor, lexicon, loadWords, played, setup, targetFor, wordsState } from '../state/store';
import { createTable, type Table } from '../state/table';
import { aliasRules, EMPTY_ROOM, masked, nameOf, ONLINE_MAX, ONLINE_MIN, parseAliasRoom, roomKind, speaker, TURN_MAX, viewFor, type AliasRoom, type AliasSettings, type AliasView } from './logic';

export interface AliasOnline {
  net: NetStore<AliasRoom>;
  shell: OnlineShell<AliasRoom>;
  /** What this phone may show; its own turn and its own corrections are in it before the room has heard of them. */
  view: ReadonlySignal<AliasView | null>;
  /** The running turn of this phone. */
  table: Table;
  /** The admin can deal: enough people in every team, in the lobby or at the end of a game. */
  canDeal: ReadonlySignal<boolean>;
  /** The teams of the lobby, with what the admin has just typed. */
  teams: ReadonlySignal<string[]>;
  pushSettings(): void;
  setTeamCount(n: number): void;
  setTeamName(i: number, name: string): void;
  otherNames(): void;
  mix(): void;
  /** A member goes over to another team of the lobby: oneself, or anybody for the admin. */
  move(who: number, team: number): void;
  deal(): void;
  /** «Почати хід» on the explainer's phone. */
  start(): boolean;
  /** Somebody else explains: their place in the team. */
  call(who: number): void;
  flip(i: number): boolean;
  last(to: number): boolean;
  next(): boolean;
  /* The admin's. */
  /** Ends the turn of a phone that is gone. */
  cut(): void;
  /** Reopens the last list. */
  list(): void;
  finish(): void;
  toLobby(): void;
}

/** This phone's setup as the room's settings. */
export function settingsFromSetup(): AliasSettings {
  const { teams: _, squads: __, ...rest } = setup.value;
  return rest;
}

/** How often the words of a running turn are told: a room of many phones behind one address has to share what relays allow. */
const TELL_MS = 2500;
const TELL_MANY_MS = 4000;
/** The room has answered, and its state has had time to reach the screen. */
const SETTLED_MS = 1200;

const OWN_KINDS = ['tlumach:turn', 'tlumach:mark', 'tlumach:last'] as const;

let instance: Promise<AliasOnline> | null = null;

export function openAliasOnline(opts: Partial<NetStoreOptions<AliasRoom>> = {}): Promise<AliasOnline> {
  instance ??= build(opts);
  return instance;
}

export async function build(opts: Partial<NetStoreOptions<AliasRoom>>): Promise<AliasOnline> {
  const net = await createNetStore<AliasRoom>({
    gameId: 'tlumach',
    rules: aliasRules,
    parseGame: parseAliasRoom,
    kindOf: roomKind,
    stageOf: (r) => (r.game ? (r.game.phase === 'end' ? 'over' : 'game') : 'lobby'),
    maxMembers: ONLINE_MAX,
    ...opts,
  });
  const act = stepped(net, 'tlumach');
  const room = (): AliasRoom | null => net.room.value?.game ?? null;
  const myIndex = (): number => (net.room.value && net.me.value ? net.room.value.members.indexOf(net.me.value) : -1);
  void loadWords();

  const told = computed(() => {
    const r = net.room.value;
    const me = net.me.value;
    return r && me ? viewFor(r.game, me, net.members.value.map((m) => m.pid), r.members) : null;
  });

  /* ─────────── This phone's copy: a running turn, or a list being corrected ─────────── */

  const copy = signal<Game | null>(null);
  /** The game and the turn it belongs to. */
  let of = { no: 0, from: -1 };
  const table = createTable(copy, lexicon, TURN_MAX);
  effect(() => {
    if (screenCaptured.value) table.pause();
  });

  const view = computed(() => {
    const v = told.value;
    const g = copy.value;
    if (!v?.table || !g) return v;
    // The word on screen is for this phone only while the turn runs on it.
    const shown = g.phase === 'review' ? masked(g) : g;
    return { ...v, phase: g.phase, from: of.from, table: { ...shown, squads: v.table.squads } };
  });

  let toldAt = -Infinity;
  let settledAt = Infinity;
  /** What the last message said, to see one that was refused. */
  let said = '';
  const drop = (why?: 'late' | 'cut') => {
    copy.value = null;
    said = '';
    if (why) toast(t(why === 'late' ? 'tlumach.online.tooLate' : 'tlumach.online.wasCut'));
  };
  const marks = (turn: Turn): string => JSON.stringify([turn.words.map((w) => w.m), turn.last?.to]);

  /** The list this phone has done with; the room is told once it has the list itself. */
  let leaving = -1;

  /** Tell the room what it does not know, take what it does, and give the copy up once they agree. */
  function sync(): void {
    const r = room();
    const g = copy.value;
    if (r?.game?.phase === 'review' && r.from === leaving) {
      leaving = -1;
      net.act('tlumach:next', { from: r.from });
    }
    if (!r?.game) return g ? drop() : undefined;
    const there = r.game;
    if (!g) {
      // The page was loaded anew: the turn is picked up where the room has it, covered.
      if ((there.phase === 'turn' || there.phase === 'last') && speaker(there) === myIndex()) {
        of = { no: r.no, from: r.from };
        copy.value = cover(there, there.turn!.left);
        table.syncClock();
      }
      return;
    }
    const at = performance.now();
    if (OWN_KINDS.some((k) => net.unacked(k))) settledAt = Infinity;
    else if (settledAt === Infinity) settledAt = at;
    const settled = at - settledAt > SETTLED_MS;

    if (r.no !== of.no) return drop();
    const known = r.from === of.from;
    // Somebody else took the turn, or the table has moved on.
    if (!known && r.step !== of.from) return drop('late');
    if (known && (there.phase === 'ready' || there.phase === 'end')) return drop();
    if (known && there.phase === 'review') {
      if (g.phase !== 'review') return drop('cut');
      if (settled || marks(there.turn!) === marks(g.turn!)) drop();
      return;
    }
    if (net.unacked('tlumach:turn')) return;
    const turn = g.turn!;
    const urgent = !known || there.phase !== g.phase || there.turn!.hidden !== turn.hidden;
    const words = JSON.stringify(turn.words);
    // Not by their number: a word that came back out of the hat stays one word.
    const more = !urgent && at - toldAt >= (net.members.value.length > 8 ? TELL_MANY_MS : TELL_MS) && JSON.stringify(there.turn!.words) !== words;
    if (!urgent && !more) return;
    const now = `${g.phase}|${turn.hidden}|${words}`;
    if (now === said) {
      // Answered and not taken: the state has not come yet, or the room has refused it.
      if (settled) drop('late');
      return;
    }
    said = now;
    toldAt = at;
    settledAt = Infinity;
    const left = Math.round(table.msLeft());
    net.act('tlumach:turn', { from: of.from, phase: g.phase, turn: { ...turn, left }, ends: net.roomNow() + left });
  }
  setInterval(sync, 250);
  effect(() => {
    void copy.value;
    void net.room.value;
    setTimeout(sync);
  });

  /* ─────────── The words every phone has heard ─────────── */

  let heard = '';
  effect(() => {
    const r = room();
    const g = r?.game;
    // Between two turns the last list is the one that can be reopened.
    const done = g?.phase === 'review' ? g : g?.phase === 'ready' || g?.phase === 'end' ? g.back : null;
    const key = r && done?.turn ? `${r.no}:${r.from}` : '';
    if (!key || key === heard || wordsState.value !== 'ready') return;
    heard = key;
    for (const w of done!.turn!.words) if (!done!.hat || w.m === 'ok') played(w.w);
    if (done!.turn!.last) played(done!.turn!.last.w);
  });

  /* ─────────── The lobby ─────────── */

  /** The admin's teams until the room has them: two quick taps on «+» are two teams. */
  const draft = signal<string[] | null>(null);
  effect(() => {
    const r = room();
    if (draft.value && (r?.game || JSON.stringify(r?.teams) === JSON.stringify(draft.value))) draft.value = null;
  });
  const teams = computed(() => draft.value ?? net.room.value?.game.teams ?? []);
  const setTeams = (next: string[]) => {
    if (!net.amAdmin.value || room()?.game) return;
    draft.value = next;
    net.act('tlumach:teams', { teams: next });
  };

  /** One tap on the list: here at once, and said outright to the room. */
  function correct(fn: (g: Game) => Game, kind: string, data: (g: Game) => Record<string, unknown>): boolean {
    const v = view.value;
    const g = copy.value ?? room()?.game;
    if (!g || v?.phase !== 'review') return false;
    const next = fn(g);
    if (next === g) return false;
    of = { no: v.no, from: v.from };
    settledAt = Infinity;
    copy.value = next;
    net.act(kind, { from: v.from, ...data(next) });
    return true;
  }

  const o: AliasOnline = {
    net,
    shell: shellFor(net, {
      game: 'tlumach',
      empty: EMPTY_ROOM,
      invite: () => t('tlumach.online.shareText', { code: net.code.value ?? '' }),
      nameOf,
      opened: () => {
        o.pushSettings();
        setTeams(resizeTeams(setup.value.teams, 2));
      },
    }),
    view,
    table,
    teams,
    canDeal: computed(() => {
      const v = told.value;
      if (!v || !net.amAdmin.value) return false;
      const n = net.members.value.length;
      // The teams of the last game are seated anew by the rules; those of the lobby are as people have chosen.
      if (v.phase === 'end' ? n < v.teams.length * MIN_SQUAD : v.phase !== 'lobby' || n < ONLINE_MIN || v.short) return false;
      return !(v.phase === 'end' ? v.table!.hat : setup.value.hat) || wordsState.value === 'ready';
    }),
    pushSettings() {
      if (net.amAdmin.value) net.act('tlumach:settings', { settings: settingsFromSetup() });
    },
    setTeamCount: (n) => setTeams(resizeTeams(teams.value, n)),
    setTeamName: (i, name) => setTeams(renameTeam(teams.value, i, name)),
    otherNames: () => setTeams(redrawNames(teams.value)),
    mix() {
      const r = room();
      if (r && !r.game) net.act('tlumach:mix', { squads: dealSquads(r.squads.flat().map(String), r.teams.length).map((s) => s.map(Number)) });
    },
    move: (who, team) => net.act('tlumach:move', { who, team }),
    deal() {
      const r = room();
      if (!r || !o.canDeal.value) return;
      if (r.game) {
        const { hat, cfg } = r.game;
        act('deal', { game: rematch(r.game, hat ? fillHat(cfg.levels, hat.words.length) : null) });
        return;
      }
      const s = setup.value;
      const cfg: Config = { sec: s.sec, target: targetFor(s, r.teams.length), penalty: s.penalty, lastWord: s.lastWord, levels: s.levels };
      // Who explains first in a team is for chance to say, not for who came first.
      const squads = r.squads.map((x) => shuffle(x.map(String)));
      o.pushSettings();
      act('deal', { game: createGame(r.teams, cfg, randInt(r.teams.length), squads, new Map(), s.hat ? fillHat(s.levels, hatFor(s, r.teams.length)) : null) });
    },
    start() {
      const r = room();
      if (!r?.game || r.game.phase !== 'ready' || !told.value?.mine) return false;
      of = { no: r.no, from: r.step };
      copy.value = r.game;
      if (table.startTurn()) return true;
      copy.value = null;
      return false;
    },
    call(who) {
      act('who', { who });
    },
    flip: (i) => correct((g) => mark(g, i), 'tlumach:mark', (g) => ({ i, m: g.turn!.words[i]!.m })),
    last: (to) => correct((g) => takeLast(g, to), 'tlumach:last', () => ({ to })),
    next() {
      const v = view.value;
      if (v?.phase !== 'review') return false;
      leaving = v.from;
      sync();
      return true;
    },
    cut: () => act('cut'),
    list: () => act('list'),
    finish: () => act('finish'),
    toLobby: () => act('lobby'),
  };
  return o;
}

/** The people of the team whose turn it is, and the place in it of whoever explains. */
export const crew = (v: AliasView) => ({ people: v.squads[teamNow(v.table!)]!, who: v.table!.who });
