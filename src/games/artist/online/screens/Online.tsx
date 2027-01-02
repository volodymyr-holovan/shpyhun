/**
 * Online «Зайвий художник» (docs/concepts/15-online-all.md §3). Loaded on demand by screens/OnlineLazy.tsx.
 *
 * One route (`artist/online`) shows whatever the room is doing: entry → searching → lobby → cards → the
 * drawing → the talk → the vote → the answers → lobby. From the first line to the last answer it is one
 * page with one sheet of paper on it: only the words above and the buttons below change.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Member } from '../../../../core/net/store';
import { Button, FitText, IconButton } from '../../../../core/ui/components';
import { GuardedButton, PassButton } from '../../../../core/ui/deal';
import { AnswerNames, AnswerWord } from '../../../../core/ui/answer';
import { auditList } from '../../../../core/ui/pass-round';
import { haptic } from '../../../../core/ui/device';
import { AdminMenu } from '../../../../core/screens/online/AdminMenu';
import { DealRoom } from '../../../../core/screens/online/Deal';
import { OwnCard, useOwnLayer } from '../../../../core/screens/online/OwnCard';
import { RoomScreen, type RoomDoors } from '../../../../core/screens/online/Room';
import { Band, CodeBlock, keepInRoom, NameSheet, PeopleList, PersonSheet } from '../../../../core/screens/online/Shared';
import { AdminLeads, StepButton } from '../../../../core/screens/online/Step';
import { trackRoom } from '../../../../core/state/join';
import { t } from '../../../../core/i18n';
import { HenCut } from '../../drawings';
import { PencilStrip } from '../../pencils';
import { autoLaps, autoOdd, clampOdd, drawerOf, linesInAll, looksAgain, mayFinish, MIN_PLAYERS, type Game } from '../../logic/engine';
import { lineAt } from '../../../../core/logic/line';
import { setup } from '../../state/store';
import { courseOf, face, Slips, useDraft } from '../../screens/Game';
import { Paper } from '../../screens/Paper';
import { GameSaid, LapsSheet, OddSheet, ThemesSheet, type SheetName } from '../../screens/Setup';
import { ONLINE_MAX, ONLINE_MIN, pointsIn, type ArtistView } from '../logic';
import { openArtistOnline, type ArtistOnline } from '../store';
import './online.css';

/** The loader's entry: opens the one store, wires the app lifecycle, returns the screen. */
export async function loadOnline() {
  const a = await openArtistOnline();
  keepInRoom(a.net);
  trackRoom('artist', a.net);
  return function OnlineRoute() {
    return <OnlineScreen a={a} />;
  };
}

export function OnlineScreen({ a }: { a: ArtistOnline }) {
  const v = a.view.value;
  const g = v?.table;
  const over = v?.phase === 'end';
  return (
    <RoomScreen
      shell={a.shell}
      ready={!!v}
      stage={!!g}
      secret={!!g && !over && v!.mySeat >= 0}
      awake={!!g && !over}
      bright={over}
      class={g && v!.phase !== 'deal' ? 'screen--drawing' : undefined}
    >
      {(doors) => (!v ? null : g ? <Round a={a} v={v} g={g} doors={doors} key={v.no} /> : <Lobby a={a} v={v} doors={doors} />)}
    </RoomScreen>
  );
}

/* ─────────────────────────── The lobby ─────────────────────────── */

function Lobby({ a, v, doors }: { a: ArtistOnline; v: ArtistView; doors: RoomDoors }) {
  const admin = a.net.amAdmin.value;
  const n = Math.max(MIN_PLAYERS, a.net.members.value.length);
  const [sheet, setSheet] = useState<SheetName | null>(null);
  const [person, setPerson] = useState<Member | null>(null);
  const [nameOpen, setNameOpen] = useState(false);
  const close = () => setSheet(null);

  // The admin's setup is the room's settings: push every change.
  const { odd, laps, off } = setup.value;
  const now = JSON.stringify([odd, laps, off]);
  const pushed = useRef('');
  useEffect(() => {
    if (admin && pushed.current && pushed.current !== now) a.pushSettings();
    pushed.current = now;
  }, [now, admin]);

  const s = v.settings;
  return (
    <div class="play online-lobby">
      <Band shell={a.shell} meta={t('core.online.room')} onBack={doors.onLeave} onConn={doors.onConn} />
      <div class="online__body">
        <CodeBlock shell={a.shell} lobby />
        <PeopleList shell={a.shell} admin={admin} onMe={() => setNameOpen(true)} onPerson={setPerson} />
        {s && (
          <div class="says">
            <GameSaid odd={s.odd ? clampOdd(s.odd, n) : autoOdd(n)} laps={s.laps || autoLaps(n)} themes={s.themes} more={s.more} onOpen={admin ? setSheet : undefined} />
          </div>
        )}
      </div>
      <div class="dock">
        <DealButton a={a} v={v} label={t('artist.setup.deal')} />
      </div>
      <OddSheet open={sheet === 'odd'} onClose={close} n={n} />
      <LapsSheet open={sheet === 'laps'} onClose={close} n={n} />
      <ThemesSheet open={sheet === 'themes'} onClose={close} />
      <PersonSheet shell={a.shell} member={person} onClose={() => setPerson(null)} />
      <NameSheet shell={a.shell} open={nameOpen} onClose={() => setNameOpen(false)} doneLabel={t('artist.setup.done')} />
    </div>
  );
}

/** The next round for the admin, what everybody waits for on the other phones. */
function DealButton({ a, v, label }: { a: ArtistOnline; v: ArtistView; label: string }) {
  if (!a.net.amAdmin.value) return <p class="note online__wait">{t('core.online.waitingAdmin')}</p>;
  if (!a.canDeal.value) return <p class="note online__wait">{t('artist.online.needPlayers', { min: ONLINE_MIN, max: ONLINE_MAX })}</p>;
  return <StepButton step={v.step} label={label} run={a.deal} />;
}

/* ─────────────────────────── The round ─────────────────────────── */

interface RoundProps {
  a: ArtistOnline;
  v: ArtistView;
  g: Game;
}

function Round({ a, v, g, doors }: RoundProps & { doors: RoomDoors }) {
  const admin = a.net.amAdmin.value;
  const [menu, setMenu] = useState(false);
  const [person, setPerson] = useState<Member | null>(null);
  const mine = useOwnLayer();
  const seated = v.mySeat >= 0;

  // One button in the corner, with the room's code on it: the admin's opens the game's menu.
  const band = (meta: string, more?: ComponentChildren) => (
    <Band shell={a.shell} meta={meta} course={v.phase === 'draw' ? courseOf(g, admin ? a.finish : undefined) : undefined} onConn={admin ? () => setMenu(true) : doors.onConn} menu={admin ? t('artist.menu.title') : undefined}>
      {more}
    </Band>
  );
  const card = (h: { onShown?: () => void; onHidden: () => void }) => (
    <OwnCard
      who={g.players[v.mySeat]!}
      face={face(v.card!.odd, v.card!.word, g.theme)}
      texts={g.texts}
      odd={t('artist.card.odd')}
      round={g.id}
      art={<HenCut />}
      open={t('artist.card.open')}
      {...h}
    />
  );

  // My line, and the phone may be lying on the table.
  const myTurn = v.drawer !== null && v.drawer === v.mySeat;
  useEffect(() => {
    if (myTurn) haptic([30, 60, 30]);
  }, [myTurn && g.lines.length]);
  // The card belongs to the drawing and the talk.
  const canLook = seated && (v.phase === 'draw' || v.phase === 'talk');
  useEffect(() => {
    if (mine.open && !canLook) mine.close();
  }, [canLook]);

  let body: ComponentChildren;
  if (v.phase === 'deal')
    body = (
      <DealRoom
        band={band('')}
        card={card}
        seated={seated}
        ready={seated && v.seats[v.mySeat]!.ready}
        onReady={a.ready}
        onAgain={a.check}
        again={t('artist.menu.myCard')}
        title={t('artist.online.ready', { ready: v.seats.filter((s) => s.ready).length, total: v.seats.length })}
        waiting={g.players.filter((_, i) => !v.seats[i]!.ready)}
        note={seated ? undefined : t('core.online.waitRound')}
        art={<PencilStrip n={g.players.length} up={(i) => v.seats[i]!.ready} />}
        onStart={admin ? a.start : undefined}
        start={t('artist.online.start')}
      />
    );
  else if (mine.open && canLook)
    body = (
      <div class="play deal deal--online">
        {band('')}
        {card({ onShown: a.check, onHidden: mine.close })}
      </div>
    );
  else body = <Table a={a} v={v} g={g} band={band} onCard={canLook ? mine.show : undefined} />;

  const before = v.phase === 'draw' || v.phase === 'talk';
  return (
    <>
      {body}
      {admin && (
        <AdminMenu
          shell={a.shell}
          title={t('artist.menu.title')}
          open={menu}
          onClose={() => setMenu(false)}
          onPerson={setPerson}
          onConn={doors.onConn}
          items={[
            before && g.lines.length > 0 && !a.sending.value && { label: t('artist.menu.takeBack'), run: a.back },
            v.phase === 'draw' && !a.sending.value && { label: t('artist.menu.skip'), run: a.skip },
            mayFinish(g) && !a.sending.value && { label: t('artist.menu.talkNow'), run: a.finish },
            (v.phase === 'ballot' || v.phase === 'tally') && { label: t('artist.vote.back'), run: a.talk },
            v.phase !== 'end' && {
              label: t('artist.online.toLobby'),
              run: a.toLobby,
              ask: { title: t('artist.online.toLobbyTitle'), body: t('artist.online.toLobbyBody'), yes: t('artist.online.toLobby') },
            },
          ]}
        />
      )}
      <PersonSheet shell={a.shell} member={person} onClose={() => setPerson(null)} />
    </>
  );
}

/* ─────────────────────────── The sheet on the table ─────────────────────────── */

/** What a scene puts around the sheet. */
interface Around {
  title: ComponentChildren;
  /** Between the sheet and the buttons. */
  below?: ComponentChildren;
  dock: ComponentChildren;
  /** Seats whose lines stay in colour; null = all. */
  only: readonly number[] | null;
}

const Title = ({ children, note }: { children: ComponentChildren; note?: string }) => (
  <div class="art__title">
    <h1 class="big">{children}</h1>
    {note && <p class="note">{note}</p>}
  </div>
);

function Table({ a, v, g, band, onCard }: RoundProps & { band: (meta: string, more?: ComponentChildren) => ComponentChildren; onCard?: () => void }) {
  const admin = a.net.amAdmin.value;
  const k = g.lines.length;
  const inAll = linesInAll(g);
  const many = v.odds > 1;
  const seated = v.mySeat >= 0;
  const myTurn = v.drawer !== null && v.drawer === v.mySeat && !a.sending.value;
  const draft = useDraft(k, { most: pointsIn(g) });
  // The lines that come while this page is open draw themselves; the own ones are there already.
  const from = useRef(k);
  from.current = Math.min(from.current, k);
  // Whose lines this phone looks at. A new scene starts with its own answer to that.
  const [seen, setSeen] = useState<{ phase: string; seat: number | null }>({ phase: v.phase, seat: null });
  const picked = seen.phase === v.phase ? seen.seat : null;
  const pick = (seat: number | null) => setSeen({ phase: v.phase, seat: seat === picked ? null : seat });
  const [replay, setReplay] = useState(1);
  const done = v.phase === 'end';

  const myCard = onCard && (
    <Button block onClick={onCard}>
      {t('artist.menu.myCard')}
    </Button>
  );
  const watching = !seated && <p class="note online__wait">{t('core.online.waitRound')}</p>;
  const admins = (label: string, run: () => void, kind?: 'secondary') => (admin ? <StepButton step={v.step} label={label} run={run} kind={kind} /> : <AdminLeads />);
  const slips = (only: readonly number[] | null, count?: (seat: number) => number | undefined) => <Slips g={g} only={only} onPick={pick} count={count} me={v.mySeat} />;
  const looks = auditList(looksAgain(g));

  const scene = (): Around => {
    switch (v.phase) {
      case 'draw': {
        const away = v.drawer !== null && !a.net.members.value.some((m) => m.pid === v.seats[v.drawer!]!.pid && m.presence !== 'offline');
        const last = k === inAll - 1;
        const next = g.players[drawerOf(g, k + 1)]!;
        return {
          only: null,
          title: (
            <h1 class="art__who">
              {g.theme}. {t(myTurn ? 'artist.online.yourTurn' : away ? 'artist.online.whoAway' : 'artist.draw.who')}{' '}
              <span class="art__name" dir="auto">
                <FitText text={myTurn ? t('artist.online.draw') : g.players[v.drawer!]!} max={84} min={28} />
              </span>
            </h1>
          ),
          dock: myTurn ? (
            <div class="art__dock">
              {draft.line ? (
                <GuardedButton armAt={draft.armAt} class="btn btn--secondary" onTap={draft.erase}>
                  {t('artist.draw.erase')}
                </GuardedButton>
              ) : (
                myCard
              )}
              <PassButton
                armAt={draft.armAt}
                word={t('artist.draw.finish')}
                sub={last ? t('artist.draw.finishSub') : t('artist.draw.passSub', { name: next })}
                aria={`${t('artist.draw.finish')} ${last ? t('artist.draw.finishSub') : t('artist.draw.passSub', { name: next })}`}
                onPass={() => {
                  haptic(8);
                  if (draft.line) a.line(draft.line);
                }}
              />
            </div>
          ) : admin && away ? (
            <div class={myCard ? 'pair pair--rows' : undefined}>
              {myCard}
              <StepButton step={v.step} label={t('artist.menu.skip')} run={a.skip} kind="secondary" />
            </div>
          ) : (
            myCard || watching
          ),
        };
      }
      case 'talk':
        return {
          only: picked === null ? null : [picked],
          title: <Title note={t('artist.talk.note')}>{t(many ? 'artist.talk.titleMany' : 'artist.talk.title')}</Title>,
          below: (
            <>
              {slips(picked === null ? null : [picked])}
              {looks && <p class="note art__looks">{t('artist.talk.looks', { list: looks })}</p>}
            </>
          ),
          dock: admin ? (
            <div class={myCard ? 'pair pair--rows' : undefined}>
              {myCard}
              <StepButton step={a.sending.value ? '' : v.step} label={t('artist.talk.vote')} run={a.ballot} />
            </div>
          ) : (
            myCard || watching
          ),
        };
      case 'ballot':
        return { ...ballot(), title: <Title note={t('artist.online.voted', votes())}>{t('artist.online.ballot')}</Title> };
      case 'tally': {
        const { leaders, cand, n, k: round } = v.tally!;
        const one = leaders.length === 1;
        const only = picked !== null ? [picked] : leaders.length ? leaders : null;
        const open = t(many ? 'artist.online.openOddMany' : 'artist.vote.openOdd');
        return {
          only,
          title: <Title>{one ? t('artist.online.most', { name: g.players[leaders[0]!]! }) : t(leaders.length ? 'artist.online.tie' : 'artist.online.nobody')}</Title>,
          below: slips(only, (seat) => (cand.includes(seat) ? n[cand.indexOf(seat)] : undefined)),
          // The second time the same number of votes is an answer: nobody was found.
          dock:
            !admin || one || (round === 1 && leaders.length > 0) ? (
              admins(open, a.openOdd)
            ) : (
              <>
                <StepButton step={v.step} label={open} run={a.openOdd} kind="secondary" />
                <StepButton step={v.step} label={t('artist.online.again')} run={a.ballot} />
              </>
            ),
        };
      }
      default:
        return {
          only: g.odd,
          title: <Title>{done ? t(many ? 'artist.end.titleMany' : 'artist.end.title') : t(many ? 'artist.vote.canGuessMany' : 'artist.vote.canGuess')}</Title>,
          below: (
            <div class="art-answers">
              <section class="answer">
                <p class="answer__what">{t(many ? 'artist.vote.oddMany' : 'artist.vote.odd')}</p>
                <AnswerNames names={g.odd.map((i) => g.players[i]!)} max={44} />
              </section>
              <section class={done ? 'answer' : 'answer answer--closed'}>
                <p class="answer__what">{t('artist.vote.word')}</p>
                {done && <AnswerWord text={g.word} max={44} min={16} />}
              </section>
            </div>
          ),
          dock: done ? (
            admin ? (
              <div class="pair">
                <StepButton step={v.step} label={t('artist.online.toLobby')} run={a.toLobby} kind="secondary" />
                <DealButton a={a} v={v} label={t('artist.end.again')} />
              </div>
            ) : (
              <DealButton a={a} v={v} label="" />
            )
          ) : (
            admins(t('artist.vote.openWord'), a.openWord)
          ),
        };
    }
  };

  const votes = () => {
    const here = v.seats.map((s, i) => (s.pid ? i : -1)).filter((i) => i >= 0);
    return { n: here.filter((i) => v.ballot!.voted[i]).length, total: here.length };
  };
  /** A tap on a name or on a line shows whose it is; the ballot is a button of its own, so looking is not voting. */
  const ballot = (): Omit<Around, 'title'> => {
    const { cand, mine } = v.ballot!;
    const chosen = picked ?? (mine >= 0 ? mine : null);
    const only = chosen === null ? (cand.length < g.players.length ? cand : null) : [chosen];
    const can = picked !== null && picked !== mine && picked !== v.mySeat && cand.includes(picked);
    const said = !seated ? t('core.online.waitRound') : mine >= 0 ? t('artist.online.myVote', { name: g.players[mine]! }) : t(picked !== null && picked === v.mySeat ? 'artist.online.notSelf' : 'artist.online.voteHint');
    // The admin votes first and counts after that.
    const counts = admin && (mine >= 0 || !seated);
    return {
      only,
      below: slips(only),
      dock: (
        <div class={counts ? 'pair' : undefined}>
          {seated && can ? (
            <GuardedButton key={picked} armAt={0} class="btn btn--primary btn--block" onTap={() => a.vote(picked!)}>
              <span class="btn__label">{t(mine >= 0 ? 'artist.online.voteChange' : 'artist.online.vote', { name: g.players[picked!]! })}</span>
            </GuardedButton>
          ) : (
            <p class="note online__wait art__said">{said}</p>
          )}
          {counts && <StepButton step={v.step} label={t('artist.online.count')} run={a.count} kind="secondary" />}
        </div>
      ),
    };
  };

  const s = scene();
  const drawing = v.phase === 'draw';
  const answers = done || v.phase === 'answers';
  return (
    <div class={['play art', drawing ? 'art--draw' : answers ? 'art--vote' : 'art--talk', done && 'is-done'].filter(Boolean).join(' ')}>
      {band(
        drawing ? t('artist.draw.count', { theme: g.theme, n: Math.min(k + 1, inAll), total: inAll }) : g.theme,
        done && <IconButton icon="refresh" label={t('artist.end.replay')} class="art__replay" onClick={() => setReplay(replay + 1)} />,
      )}
      {s.title}
      <div class="art__stage">
        <Paper
          g={g}
          now={drawing ? v.drawer : null}
          hand={myTurn && drawing ? draft.hand : undefined}
          only={s.only}
          fresh={(i) => !done && i >= from.current && drawerOf(g, i) !== v.mySeat}
          replay={done ? replay : 0}
          onTap={
            v.phase === 'talk' || v.phase === 'ballot' || v.phase === 'tally'
              ? (x, y) => {
                  const line = lineAt(g.lines, x, y);
                  pick(line === null ? null : drawerOf(g, line));
                }
              : undefined
          }
        />
        {drawing && k === 0 && myTurn && !draft.line && <p class="art__hint">{t('artist.draw.hint')}</p>}
      </div>
      {s.below}
      <div class="dock">{s.dock}</div>
    </div>
  );
}
