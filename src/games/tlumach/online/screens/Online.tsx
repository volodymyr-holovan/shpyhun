/**
 * Online Alias (docs/concepts/15-online-all.md §4). Loaded on demand by screens/OnlineLazy.tsx.
 *
 * One route (`tlumach/online`) shows whatever the room is doing: entry → searching → lobby with the teams →
 * turns → the end → lobby. The word is only on the phone of whoever explains, on the same screens as in the
 * offline game; the other phones keep the time and the list for the table.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Member } from '../../../../core/net/store';
import { Button, Choice, Say, Sheet, Stepper } from '../../../../core/ui/components';
import { haptic } from '../../../../core/ui/device';
import { AdminMenu } from '../../../../core/screens/online/AdminMenu';
import { RoomScreen, type RoomDoors } from '../../../../core/screens/online/Room';
import { Band, CodeBlock, ConnBadge, keepInRoom, marksOf, NameSheet, PersonSheet } from '../../../../core/screens/online/Shared';
import { StepButton } from '../../../../core/screens/online/Step';
import { trackRoom } from '../../../../core/state/join';
import { t, tn } from '../../../../core/i18n';
import { courseOf } from '../../screens/course';
import { LAST_MS, MAX_TEAMS, MIN_TEAMS, teamNow, type Game } from '../../logic/engine';
import { canRedraw } from '../../logic/names';
import { retryWords, setup, wordsState } from '../../state/store';
import { Done, NameField, RuleSheets, RulesSaid } from '../../screens/Setup';
import { flash, LastWord, Ready, Tide, TurnView } from '../../screens/Turn';
import { Finale, Review, Slips } from '../../screens/Review';
import type { BandOf } from '../../screens/parts';
import { ONLINE_MIN, type AliasView, type Person } from '../logic';
import { openAliasOnline, settingsFromSetup, type AliasOnline } from '../store';
import './online.css';

/** The loader's entry: opens the one store, wires the app lifecycle, returns the screen. */
export async function loadOnline() {
  const a = await openAliasOnline();
  keepInRoom(a.net);
  trackRoom('tlumach', a.net);
  return function OnlineRoute() {
    return <OnlineScreen a={a} />;
  };
}

export function OnlineScreen({ a }: { a: AliasOnline }) {
  const v = a.view.value;
  const over = v?.phase === 'end';
  const on = !!v?.table && !over;
  return (
    // The flag is up before the first word appears, and stays while the list is checked.
    <RoomScreen shell={a.shell} ready={!!v} stage={!!v?.table} secret={on && v!.mine} awake={on} bright={over}>
      {(doors) => (!v ? null : v.table ? <Play a={a} v={v} g={v.table} doors={doors} key={v.no} /> : <Lobby a={a} v={v} doors={doors} />)}
    </RoomScreen>
  );
}

const memberOf = (a: AliasOnline, p: Person): Member | undefined => a.net.members.value.find((m) => m.pid === p.pid);
const isAway = (a: AliasOnline, p: Person): boolean => (memberOf(a, p)?.presence ?? 'offline') === 'offline';

/* ─────────────────────────── The lobby ─────────────────────────── */

type LobbySheet = Parameters<typeof RuleSheets>[0]['sheet'] | 'mine' | 'name';

function Lobby({ a, v, doors }: { a: AliasOnline; v: AliasView; doors: RoomDoors }) {
  const admin = a.net.amAdmin.value;
  const [sheet, setSheet] = useState<LobbySheet>(null);
  const [person, setPerson] = useState<Member | null>(null);
  const close = () => setSheet(null);
  const teams = admin ? a.teams.value : v.teams;

  // The admin's setup is the room's settings: push every change.
  const now = JSON.stringify(settingsFromSetup());
  const pushed = useRef('');
  useEffect(() => {
    if (admin && pushed.current && pushed.current !== now) a.pushSettings();
    pushed.current = now;
  }, [now, admin]);

  const at = person ? v.squads.findIndex((s) => s.some((p) => p.pid === person.pid)) : -1;
  const who = person ? v.squads[at]?.find((p) => p.pid === person.pid) : undefined;
  return (
    <div class="play online-lobby">
      <Band shell={a.shell} meta={t('core.online.room')} onBack={doors.onLeave} onConn={doors.onConn} />
      <div class="online__body">
        <CodeBlock shell={a.shell} lobby />
        <div class="crews">
          {v.squads.map((people, i) => (
            <section class="crew" key={i}>
              <h2 class="crew__name" dir="auto">
                {teams[i] ?? v.teams[i]}
              </h2>
              <ul class="people">
                {people.length === 0 && <li class="note">{t('tlumach.online.empty')}</li>}
                {people.map((p) => {
                  const m = memberOf(a, p);
                  const marks = m ? marksOf(m) : '';
                  return (
                    <li key={p.i} class={`people__row people__row--${m?.presence ?? 'offline'}`}>
                      <button type="button" class="people__btn" disabled={!m || (!m.me && !admin)} onClick={() => (m!.me ? setSheet('name') : setPerson(m!))}>
                        <span class="people__name" dir="auto">
                          {p.name}
                        </span>
                        {marks && <span class="people__marks">{marks}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
        {v.settings && (
          <div class="says">
            {v.myTeam >= 0 && <Say text={t('tlumach.online.sayMine')} value={teams[v.myTeam] ?? v.teams[v.myTeam]!} onClick={() => setSheet('mine')} />}
            <RulesSaid
              s={v.settings}
              teams={teams.length}
              onOpen={admin ? setSheet : undefined}
              between={admin && <Say text={t('tlumach.online.sayTeams')} value={tn('tlumach.online.teams', teams.length)} onClick={() => setSheet('teams')} />}
            />
          </div>
        )}
      </div>
      <div class="dock">
        <DealButton a={a} v={v} label={t('tlumach.setup.next')} />
      </div>
      <RuleSheets sheet={sheet === 'mine' || sheet === 'name' ? null : sheet} teams={teams.length} onClose={close} />
      <TeamsSheet a={a} open={sheet === 'teams'} onClose={close} />
      <Sheet open={sheet === 'mine'} onClose={close} title={t('tlumach.online.mine')} footer={<Done onClick={close} />}>
        <div class="choices" role="radiogroup" aria-label={t('tlumach.online.mine')}>
          {v.squads.map((people, i) => (
            <Choice
              key={i}
              on={i === v.myTeam}
              title={v.teams[i]!}
              hint={people.map((p) => p.name).join(t('tlumach.setup.listJoin')) || t('tlumach.online.empty')}
              onPick={() => a.move(v.squads[v.myTeam]!.find((p) => p.pid === a.net.me.value)!.i, i)}
            />
          ))}
        </div>
      </Sheet>
      <PersonSheet shell={a.shell} member={person} onClose={() => setPerson(null)}>
        {who &&
          v.teams.map(
            (name, i) =>
              i !== at && (
                <Button
                  key={i}
                  block
                  onClick={() => {
                    a.move(who.i, i);
                    setPerson(null);
                  }}
                >
                  {t('tlumach.online.moveTo', { name })}
                </Button>
              ),
          )}
      </PersonSheet>
      <NameSheet shell={a.shell} open={sheet === 'name'} onClose={close} doneLabel={t('tlumach.setup.done')} />
    </div>
  );
}

/** The admin's teams: how many, their names, everybody dealt anew. */
function TeamsSheet({ a, open, onClose }: { a: AliasOnline; open: boolean; onClose: () => void }) {
  const teams = a.teams.value;
  const [editing, setEditing] = useState<number | null>(null);
  const close = () => {
    setEditing(null);
    onClose();
  };
  return (
    <Sheet open={open} onClose={close} title={t('tlumach.setup.teamsTitle')} footer={<Done onClick={close} />}>
      <Stepper label={t('tlumach.setup.teamsStepper')} value={teams.length} min={MIN_TEAMS} max={MAX_TEAMS} onChange={a.setTeamCount} />
      <ul class="squads">
        {teams.map((name, i) => (
          <li class="squad" key={i}>
            {editing === i ? (
              <NameField key={`edit-${i}`} name={name} onSave={(x) => a.setTeamName(i, x)} onDone={() => setEditing(null)} />
            ) : (
              <button type="button" class="squad__name" aria-label={t('tlumach.setup.rename', { name })} onClick={() => setEditing(i)}>
                <span dir="auto">{name}</span>
              </button>
            )}
          </li>
        ))}
      </ul>
      <div class="pair">
        {canRedraw(teams) && <Button onClick={a.otherNames}>{t('tlumach.setup.otherNames')}</Button>}
        <Button onClick={a.mix}>{t('tlumach.setup.reshuffle')}</Button>
      </div>
    </Sheet>
  );
}

/** The next game for the admin, or why there cannot be one; what everybody waits for on the other phones. */
function DealButton({ a, v, label }: { a: AliasOnline; v: AliasView; label: string }) {
  if (!a.net.amAdmin.value) return <p class="note online__wait">{t('core.online.waitingAdmin')}</p>;
  if (a.canDeal.value) return <StepButton step={v.step} label={label} run={a.deal} />;
  if (a.net.members.value.length < ONLINE_MIN) return <p class="note online__wait">{t('tlumach.online.needPlayers')}</p>;
  // A hat is filled on this phone, so it needs the lists; and there must be two people to every team.
  if ((v.phase === 'end' ? !!v.table!.hat : setup.value.hat) && wordsState.value !== 'ready')
    return wordsState.value === 'failed' ? (
      <Button kind="primary" block onClick={retryWords}>
        {t('tlumach.words.retry')}
      </Button>
    ) : (
      <p class="note online__wait">{t('tlumach.setup.loading')}</p>
    );
  return <p class="note online__wait">{t('tlumach.setup.tooFew')}</p>;
}

/* ─────────────────────────── The game ─────────────────────────── */

interface PlayProps {
  a: AliasOnline;
  v: AliasView;
  g: Game;
}

function Play({ a, v, g, doors }: PlayProps & { doors: RoomDoors }) {
  const admin = a.net.amAdmin.value;
  const [menu, setMenu] = useState(false);
  const [person, setPerson] = useState<Member | null>(null);

  // The three signs of a lost screen that cover a word, as in the offline game.
  useEffect(() => {
    const hide = () => void a.table.pause();
    const vis = () => {
      if (document.visibilityState === 'hidden') hide();
    };
    window.addEventListener('blur', hide);
    window.addEventListener('pagehide', hide);
    document.addEventListener('visibilitychange', vis);
    return () => {
      window.removeEventListener('blur', hide);
      window.removeEventListener('pagehide', hide);
      document.removeEventListener('visibilitychange', vis);
      flash.value = 0;
      hide();
    };
  }, []);

  // The end of the time and of the game is felt on every phone; the sound is the explainer's phone's.
  const was = useRef(v.phase);
  useEffect(() => {
    if (was.current === 'turn' && (v.phase === 'last' || v.phase === 'review') && !v.mine) {
      flash.value++;
      haptic([260, 90, 260]);
    }
    if (v.phase === 'end' && was.current !== 'end') haptic([60, 130, 60, 130, 320]);
    was.current = v.phase;
  }, [v.phase]);
  // My turn to explain, and the phone may be lying on the table.
  useEffect(() => {
    if (v.mine && v.phase === 'ready') haptic([30, 60, 30]);
  }, [v.mine && v.phase === 'ready']);
  const scene = `${v.phase}-${g.round}-${g.pos}`;

  const onConn = () => {
    // Nobody can explain from under a sheet.
    a.table.pause();
    if (admin) setMenu(true);
    else doors.onConn();
  };
  const menuLabel = admin ? t('tlumach.menu.title') : undefined;
  const band: BandOf = (meta) => <Band shell={a.shell} meta={meta} course={v.phase === 'end' ? undefined : courseOf(g, admin ? a.finish : undefined, v.phase === 'turn' || v.phase === 'last' ? t('tlumach.menu.finishBodyTurn') : undefined)} onConn={onConn} menu={menuLabel} />;
  const corner = <ConnBadge shell={a.shell} onClick={onConn} menu={menuLabel} />;

  let body: ComponentChildren;
  if (v.phase === 'ready') body = <Before a={a} v={v} g={g} band={band} key={scene} />;
  else if (v.phase === 'end')
    body = (
      <Finale g={g} band={band('')} mine={v.myTeam}>
        {admin && (
          <div class="pair">
            {g.back && <StepButton step={v.step} label={t('tlumach.end.list')} run={a.list} kind="secondary" />}
            <StepButton step={v.step} label={t('tlumach.online.toLobby')} run={a.toLobby} kind="secondary" />
          </div>
        )}
        <DealButton a={a} v={v} label={t('tlumach.end.again')} />
      </Finale>
    );
  else if (v.phase === 'review') {
    const edits = v.mine || admin;
    const name = v.speaker?.name ?? '';
    body = (
      <Review
        g={g}
        band={band}
        edit={edits ? a : null}
        hint={edits ? t('tlumach.review.hint') : t('tlumach.online.hint', { name })}
        onNext={a.next}
        dock={edits ? undefined : <p class="note online__wait">{v.myTeam < 0 ? t('tlumach.online.fromNext') : t('tlumach.online.next', { name })}</p>}
        key={scene}
      />
    );
  } else if (!v.mine) body = <Listen a={a} v={v} g={g} band={band} key={`${g.round}-${g.pos}`} />;
  else if (v.phase === 'turn') body = <TurnView g={g} table={a.table} band={band} corner={corner} key={scene} />;
  else body = <LastWord g={g} table={a.table} corner={corner} key={scene} />;

  const running = v.phase === 'turn' || v.phase === 'last';
  const crew = v.phase === 'end' ? [] : v.squads[teamNow(g)]!;
  const place = person ? crew.findIndex((p) => p.pid === person.pid) : -1;
  return (
    <>
      {body}
      {flash.value > 0 && <div class="tl-flash" key={flash.value} aria-hidden="true" />}
      {/* The end of the time, for a screen reader. Never the word: the team would hear it. */}
      <div class="visually-hidden" role="status" aria-live="assertive">
        {v.phase === 'last' ? t('tlumach.last.title') : v.phase === 'review' ? t('tlumach.turn.over') : ''}
      </div>
      {admin && (
        <AdminMenu
          shell={a.shell}
          title={t('tlumach.menu.title')}
          open={menu}
          onClose={() => setMenu(false)}
          onPerson={setPerson}
          onConn={doors.onConn}
          note={(m) => v.teams[v.squads.findIndex((s) => s.some((p) => p.pid === m.pid))] ?? ''}
          items={[
            v.phase === 'ready' && !!g.back && { label: t('tlumach.menu.list'), run: a.list },
            running && !v.mine && { label: t('tlumach.online.cut'), run: a.cut, ask: { title: t('tlumach.online.cutTitle'), body: t('tlumach.online.cutBody'), yes: t('tlumach.online.cut') } },
            v.phase !== 'end' && {
              label: t('tlumach.menu.finish'),
              run: a.finish,
              ask: { title: t('tlumach.menu.finishTitle'), body: t(running ? 'tlumach.menu.finishBodyTurn' : 'tlumach.menu.finishBody'), yes: t('tlumach.menu.finishYes') },
            },
            v.phase !== 'end' && {
              label: t('tlumach.online.toLobby'),
              run: a.toLobby,
              ask: { title: t('tlumach.online.toLobbyTitle'), body: t('tlumach.online.toLobbyBody'), yes: t('tlumach.online.toLobby') },
            },
          ]}
        />
      )}
      <PersonSheet shell={a.shell} member={person} onClose={() => setPerson(null)}>
        {v.phase === 'ready' && place >= 0 && place !== g.who && (
          <Button
            block
            onClick={() => {
              a.call(place);
              setPerson(null);
            }}
          >
            {t('tlumach.online.call', { name: crew[place]!.name })}
          </Button>
        )}
      </PersonSheet>
    </>
  );
}

/** The hand-over: the explainer's phone starts the turn, a teammate can take it over, the rest look at the race. */
function Before({ a, v, g, band }: PlayProps & { band: BandOf }) {
  const admin = a.net.amAdmin.value;
  const away = !!v.speaker && isAway(a, v.speaker);
  const crew = v.squads[teamNow(g)]!;
  const myPlace = crew.findIndex((p) => p.pid === a.net.me.value);
  const spare = crew.findIndex((p, i) => i !== g.who && !isAway(a, p));

  let dock: ComponentChildren = '';
  if (v.short)
    dock = (
      <>
        <p class="note">{t('tlumach.setup.tooFew')}</p>
        {admin && <StepButton step={v.step} label={t('tlumach.online.toLobby')} run={a.toLobby} />}
      </>
    );
  else if (v.mine) dock = undefined;
  else if (myPlace >= 0) dock = <StepButton step={v.step} label={t('tlumach.online.takeOver')} run={() => a.call(myPlace)} kind={away ? 'primary' : 'secondary'} />;
  else if (admin && away && spare >= 0) dock = <StepButton step={v.step} label={t('tlumach.online.call', { name: crew[spare]!.name })} run={() => a.call(spare)} />;
  return <Ready g={g} band={band} start={a.start} online={{ who: v.mine ? t('tlumach.online.youExplain') : t(away ? 'tlumach.online.away' : 'tlumach.ready.explains'), dock, team: v.myTeam }} />;
}

/** Whole seconds until `ends` by the room's clock; what the paused turn had left while it stands. */
function useRoomClock(a: AliasOnline, ends: number, left: number): number {
  const read = () => Math.max(0, Math.ceil((ends ? ends - a.net.roomNow() : left) / 1000));
  const [, redraw] = useState(0);
  const sec = read();
  const shown = useRef(sec);
  shown.current = sec;
  useEffect(() => {
    if (!ends) return;
    const id = setInterval(() => {
      if (read() !== shown.current) redraw((n) => n + 1);
    }, 200);
    return () => clearInterval(id);
  }, [ends]);
  return sec;
}

/** A running turn on the phones of those who listen: whose it is, the time, what has been said. Never the word. */
function Listen({ a, v, g, band }: PlayProps & { band: BandOf }) {
  const turn = g.turn!;
  const last = v.phase === 'last';
  const alone = g.cfg.lastWord === 'own';
  const own = v.myTeam === teamNow(g);
  const guessing = own || (last && !alone);
  const total = last ? LAST_MS : g.cfg.sec * 1000;
  const sec = useRoomClock(a, v.ends, Math.min(turn.left, total));
  const name = v.speaker?.name ?? '';
  const away = !!v.speaker && isAway(a, v.speaker);
  const asked = last && turn.hidden;
  const paused = !last && turn.hidden;
  const [before, after = ''] = t(away ? 'tlumach.online.away' : 'tlumach.ready.explains').split('{value}');

  let say = '';
  if (asked) say = t(alone ? 'tlumach.online.whetherSays' : 'tlumach.online.whoSays', { name });
  else if (v.myTeam >= 0 || last) say = t(guessing ? 'tlumach.online.guess' : 'tlumach.online.listen');
  const list = useRef<HTMLDivElement>(null);
  // The newest word is in sight.
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [turn.words.length]);
  return (
    <div class="play tl-turn tl-listen">
      <Tide sec={sec} total={total / 1000} running={v.ends > 0} />
      {band('')}
      <div class="tl-listen__main">
        <div class="tl-listen__top">
          <h1 class="tl-ready__h">
            {last ? t(alone ? 'tlumach.last.titleOwn' : 'tlumach.last.title') : t(own ? 'tlumach.online.turnMine' : 'tlumach.ready.turnOf')}{' '}
            {!last && (
              <span class="tl-listen__team" dir="auto">
                {g.teams[teamNow(g)]}
              </span>
            )}
          </h1>
          {!asked && (
            <p class="lead">
              {before}
              <b dir="auto">{name}</b>
              {after}
            </p>
          )}
          <p class="tl-listen__say">{paused ? t('tlumach.turn.covered') : say}</p>
        </div>
        <div class="tl-listen__list" ref={list}>
          <Slips g={g} many guessed={g.hat !== null} />
        </div>
      </div>
      <div class="dock">
        {away && a.net.amAdmin.value && <StepButton step={`${v.step}-${away}`} label={t('tlumach.online.cut')} run={a.cut} kind="secondary" />}
        {v.myTeam < 0 && <p class="note online__wait">{t('tlumach.online.fromNext')}</p>}
        {!asked && (
          <p class="timer__digits tl-listen__sec" role="timer" aria-label={t('tlumach.turn.secondsLeft', { n: sec })}>
            {sec}
          </p>
        )}
      </div>
    </div>
  );
}
