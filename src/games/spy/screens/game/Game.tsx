import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { game, setGame, startGame, endGame, GameError, library, setup, writeName } from '../../state/store';
import {
  addMinute,
  backToTalk,
  callVote,
  cardFor,
  clockWaits,
  comeBack,
  countAbsence,
  dealNext,
  extraOpens,
  goAway,
  isTimerRunning,
  openAnswer,
  pauseTimer,
  rechecks,
  recordCheck,
  recordOpen,
  renameSeat,
  resumeTimer,
  timeLeft,
  type Game as GameState,
} from '../../logic/engine';
import { buildPool, sortWords, searchKey } from '../../logic/pool';
import { Button, Dialog, IconButton, Screen, Sheet, SearchField, toast, FitText } from '../../../../core/ui/components';
import { PeopleSheet } from '../../../../core/ui/people';
import { Answer, AnswerNames, AnswerWord, type AnswerProps } from '../../../../core/ui/answer';
import { Course, type CourseOf } from '../../../../core/ui/course';
import { auditList, PassRound, RecheckSheet } from '../../../../core/ui/pass-round';
import { nearPairs } from '../../data/builtin';
import { CoverCrow, faceOf, noteRoom, spyWord } from './RoleCard';
import { CountingWire } from '../../drawings';
import { usePeople } from '../Setup';
import { resetTo, route } from '../../../../core/ui/nav';
import { GuardedButton, HANDOVER_GUARD_MS, PASS_MIN_VIEW_MS } from '../../../../core/ui/deal';
import { signal } from '@preact/signals';
import { haptic, primeAudio, useClockSounds, useWakeLock } from '../../../../core/ui/device';
import { formatClock, useNow } from '../../../../core/ui/clock';
import { locale, t } from '../../../../core/i18n';
import { askFeedback, FeedbackCorner } from '../../../../core/ui/feedback';

/* ─────────────────────────── Shell ─────────────────────────── */

type Leave = null | 'deal' | 'round';

/** Set by the app-wide back guard; the game screen shows the leave dialog from it. */
export const leaveAsk = signal<Leave>(null);

/**
 * Installed once at boot (not in a component effect, which would leave a window
 * right after navigation where a fast back press slips through).
 */
export function gameBackGuard(): boolean {
  const cur = game.value;
  if (route.value.name !== 'spy/game' || !cur || cur.phase === 'reveal') return true;
  document.documentElement.classList.remove('role-open');
  // Also cancels a press still inside the reveal delay, so the card can't open under the dialog.
  window.dispatchEvent(new Event('blur'));
  leaveAsk.value = cur.phase === 'deal' ? 'deal' : 'round';
  return false;
}

const update = (fn: (x: GameState, now: number) => GameState) => {
  const cur = game.value;
  if (cur) setGame(fn(cur, Date.now()));
};

/** The app leaves the screen and comes back: the clock must not run out for an empty table. */
function useAway(): void {
  useEffect(() => {
    const vis = () => update(document.visibilityState === 'visible' ? comeBack : goAway);
    const hide = () => update(goAway);
    vis();
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('pagehide', hide);
    return () => {
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('pagehide', hide);
    };
  }, []);
}

export function GameScreen() {
  const g = game.value;
  const leave = leaveAsk.value;
  const [peopleOpen, setPeopleOpen] = useState(false);
  const people = usePeople();
  const setLeave = (v: Leave) => {
    leaveAsk.value = v;
  };
  useWakeLock(!!g && g.phase !== 'reveal');
  useAway();
  useEffect(() => () => {
    leaveAsk.value = null;
  }, []);

  if (!g) {
    return (
      <Screen name="game" game="spy" stage>
        <div class="play">
          <h1 class="big">{t('spy.game.ended')}</h1>
          <div class="dock">
            <Button kind="primary" size="lg" block onClick={() => resetTo({ name: 'spy/home' })}>
              {t('spy.game.toHome')}
            </Button>
          </div>
        </div>
      </Screen>
    );
  }

  const near = g.near !== null;
  const redeal = () => {
    setLeave(null);
    setPeopleOpen(false);
    try {
      startGame();
      toast(t('spy.game.leave.redealt'));
    } catch (e) {
      toast(e instanceof GameError ? e.message : t('spy.game.leave.redealFailed'));
    }
  };

  return (
    <Screen name="game" game="spy" stage bright={g.phase === 'reveal'}>
      {g.phase === 'deal' && <Deal g={g} key={`${g.id}-${g.dealIdx}`} onMenu={() => setLeave('deal')} />}
      {(g.phase === 'round' || g.phase === 'ready') && <Round g={g} onMenu={() => setLeave('round')} />}
      {(g.phase === 'vote' || g.phase === 'reveal') && <Vote g={g} onMenu={() => setLeave('round')} />}
      <Dialog
        open={leave !== null}
        title={leave === 'deal' ? t('spy.game.leave.dealTitle') : t('spy.game.leave.roundTitle')}
        onClose={() => setLeave(null)}
        actions={[
          { label: t('spy.game.leave.continue'), kind: 'primary', onClick: () => setLeave(null) },
          { label: t('spy.game.leave.redeal'), kind: 'secondary', onClick: redeal },
          {
            label: t('spy.game.leave.people'),
            kind: 'secondary',
            onClick: () => {
              setLeave(null);
              setPeopleOpen(true);
            },
          },
          {
            label: t('core.feedback.button'),
            kind: 'secondary',
            onClick: () => {
              setLeave(null);
              askFeedback('spy');
            },
          },
          {
            label: t('spy.game.leave.quit'),
            kind: 'secondary',
            onClick: () => {
              setLeave(null);
              endGame();
              resetTo({ name: 'spy/home' });
            },
          },
        ]}
      >
        <p>{t(leave === 'deal' ? (near ? 'spy.game.leave.dealTextNear' : 'spy.game.leave.dealText') : near ? 'spy.game.leave.roundTextNear' : 'spy.game.leave.roundText')}</p>
      </Dialog>
      {/* From the ⋯ menu a new deal follows; after the reveal the change waits for «Ще раунд». */}
      <PeopleSheet {...people} open={peopleOpen} onClose={() => setPeopleOpen(false)} action={{ label: t('spy.game.leave.redeal'), onClick: redeal }} />
    </Screen>
  );
}

/* ─────────────────────────── Deal ─────────────────────────── */

function Deal({ g, onMenu }: { g: GameState; onMenu: () => void }) {
  const near = g.near !== null;
  const i = g.dealIdx;
  const texts = useRoundList(g);
  const room = useNoteRoom(g);
  const lang = locale.value; // the card's wording follows the UI language
  const face = useMemo(() => faceOf(cardFor(g, i), near), [g.id, i, lang]);
  const change = (fn: (x: GameState) => GameState) => {
    const cur = game.value;
    if (cur) setGame(fn(cur));
  };
  return (
    <PassRound
      round={g.id}
      players={g.players}
      idx={i}
      seen={(g.opens[i] ?? 0) > 0}
      face={face}
      texts={texts}
      odd={spyWord()}
      room={room}
      art={<CoverCrow />}
      // Lands when the player has passed the phone on: while a card is open nothing else moves.
      count={<CountingWire n={g.players.length} landed={g.players.map((_, k) => k < i)} />}
      canName={!setup.value.useNames}
      words={{
        open: t(near ? 'spy.game.card.openNear' : 'spy.game.card.open'),
        hidden: t(near ? 'spy.game.deal.hintHiddenNear' : 'spy.game.deal.hintHidden'),
        again: t('spy.game.deal.again'),
        passAria: (name) => t(near ? 'spy.game.deal.passAriaNear' : 'spy.game.deal.passAria', { name }),
        hideAria: t(near ? 'spy.game.deal.hideAriaNear' : 'spy.game.deal.hideAria'),
      }}
      onOpen={() => change((x) => recordOpen(x, i))}
      onPass={() => change(dealNext)}
      onName={(name) => {
        change((x) => renameSeat(x, i, name));
        writeName(i, game.value!.players[i]!);
      }}
      onMenu={onMenu}
    />
  );
}

/* ─────────────────────────── Round ─────────────────────────── */

/** Everybody, from the one who begins: that is the order in which they speak. */
const courseOf = (g: GameState): CourseOf => ({
  title: t('core.course.people'),
  steps: g.players.map((_, k) => ({ label: g.players[(g.starter + k) % g.players.length]! })),
  now: 0,
});

function Round({ g, onMenu }: { g: GameState; onMenu: () => void }) {
  const hasTimer = g.timerTotal > 0;
  const running = isTimerRunning(g);
  const now = useNow(hasTimer && (running || !!g.awayEndsAt)); // away: «лишиться 0:41» goes on counting
  const left = timeLeft(g, now);
  const over = hasTimer && left <= 0;
  const waits = clockWaits(g);
  const away = !running && !!g.awayEndsAt && !over;
  useClockSounds(left, running);
  const list = useRoundList(g);
  const opens = auditList(extraOpens(g));
  const checks = auditList(rechecks(g));
  // «Схоже слово» has no list: both words on it would tell the spy everything.
  const near = g.near !== null;
  const listed = useRoom(!near && list.length <= TABLE_LIST_MAX ? (hasTimer ? 980 : 780) : Infinity, `${g.id}-${opens}-${checks}-${away}`);
  const [listOpen, setListOpen] = useState(false);
  const [checkOpen, setCheckOpen] = useState(false);
  const [since] = useState(() => performance.now());

  const starter = g.players[g.starter]!;
  const asking = g.mode === 'questions';
  const start = () => {
    primeAudio(); // iOS: audio must be unlocked by a tap before the clock can sound
    update(resumeTimer);
  };

  return (
    <div class={['play round', over && 'is-over', away && 'is-away', !hasTimer && 'round--notimer', listed && 'round--listed'].filter(Boolean).join(' ')}>
      <div class="band">
        <Course of={courseOf(g)} />
        <IconButton icon="more" label={t('spy.game.menu')} class="icon-btn--menu band__end" onClick={onMenu} />
      </div>

      <div class="round__body">
        {hasTimer && (
          <section class={['timer', !running && !over && 'is-paused', Math.max(left, g.timerTotal) >= 600_000 && 'timer--long'].filter(Boolean).join(' ')} role="timer" aria-live="off" aria-label={t('spy.game.round.clockLabel')}>
            <p class="timer__digits">{formatClock(left)}</p>
            {away ? (
              <p class="note">{t('spy.game.round.awayNote')}</p>
            ) : (
              !waits &&
              !over && (
                <div class="timer__controls">
                  <button type="button" class="chip" onClick={() => update(running ? pauseTimer : resumeTimer)}>
                    {running ? t('spy.game.round.pause') : t('spy.game.round.resume')}
                  </button>
                  <button type="button" class="chip" aria-label={t('spy.game.round.addMinuteAria')} onClick={() => update(addMinute)}>
                    {t('spy.game.round.addMinute')}
                  </button>
                </div>
              )
            )}
          </section>
        )}

        <section class="round__lead">
          {over ? (
            <h1 class="big">{t('spy.game.round.timeUpTitle')}</h1>
          ) : (
            <>
              <h1 class="round__starter">
                {t(asking ? 'spy.game.round.starterQuestions' : 'spy.game.round.starterWords')}{' '}
                <span class="round__name">
                  <FitText text={starter} max={!listed ? 92 : window.innerHeight >= 1000 ? 84 : 48} min={34} key={listed ? 'small' : 'large'} />
                </span>
              </h1>
              <p class="lead">{t(near ? 'spy.game.round.ruleNear' : asking ? 'spy.game.round.ruleQuestions' : 'spy.game.round.ruleWords')}</p>
            </>
          )}
        </section>

        {listed && <LocationList items={list} />}

        {(opens || checks) && (
          <div class="round__audit">
            {opens && <p>{t('spy.game.round.auditOpens', { list: opens })}</p>}
            {checks && <p>{t(near ? 'spy.game.round.auditChecksNear' : 'spy.game.round.auditChecks', { list: checks })}</p>}
          </div>
        )}
      </div>

      <CountingWire n={g.players.length} landed={g.players.map(() => true)} />

      <div class="dock">
        <div class="pair">
          {!listed && !near && <Button onClick={() => setListOpen(true)}>{t('spy.game.round.locations')}</Button>}
          {g.allowRecheck && <Button onClick={() => setCheckOpen(true)}>{t(near ? 'spy.game.round.myWord' : 'spy.game.round.myRole')}</Button>}
        </div>
        {away ? (
          <>
            <Button block onClick={() => update(countAbsence)}>
              {g.awayEndsAt! > now ? t('spy.game.round.awayCount', { time: formatClock(g.awayEndsAt! - now) }) : t('spy.game.round.awayOver')}
            </Button>
            <Button kind="primary" block onClick={start}>
              {t('spy.game.round.awayResume', { time: formatClock(left) })}
            </Button>
          </>
        ) : waits ? (
          // Under the last «Сховати»: a double tap there must not start the clock.
          <GuardedButton armAt={since + HANDOVER_GUARD_MS} class="btn btn--primary btn--block" onTap={start}>
            {t('spy.game.round.startClock')}
          </GuardedButton>
        ) : (
          <GuardedButton armAt={since + HANDOVER_GUARD_MS} class="btn btn--primary btn--block" onTap={() => update(callVote)}>
            {t('spy.game.round.vote')}
          </GuardedButton>
        )}
      </div>

      {!near && <LocationsSheet list={list} open={listOpen} onClose={() => setListOpen(false)} />}
      {g.allowRecheck && <Recheck g={g} open={checkOpen} onClose={() => setCheckOpen(false)} />}
    </div>
  );
}

/**
 * The public list the spy guesses from. Same for everyone; nothing marks the answer. For «Схоже слово» it
 * is never shown: all the words there are, so the size of the letters says nothing about the other word.
 */
function useRoundList(g: GameState): string[] {
  return useMemo(() => {
    if (g.near !== null) return [...nearPairs.value.flat(), g.location, g.near];
    if (g.list) return g.list;
    const ids = new Set(g.moduleIds);
    const mods = library.value.filter((m) => ids.has(m.id));
    const pool = buildPool(mods.map((m) => ({ id: m.id, locations: m.locations, disabled: m.disabled })));
    const texts = pool.map((p) => p.text);
    // The answer must be in the list even if its module was edited mid-game.
    if (!pool.some((p) => p.key === g.locationKey)) texts.push(g.location);
    return sortWords(texts);
  }, [g.id, g.list, library.value]);
}

/** The room every card keeps when the spies know one another (RoleCard.tsx). */
function useNoteRoom(g: GameState): string | undefined {
  return useMemo(() => {
    if (!g.spiesKnowEachOther || g.spies.length < 2) return undefined;
    const ids = new Set(g.moduleIds);
    return noteRoom(g.players, g.spies.length, library.value.filter((m) => ids.has(m.id)).map((m) => m.name));
  }, [g.id, g.players]);
}

/** More than this never fits under the starter's name. */
const TABLE_LIST_MAX = 24;

/**
 * Is there room on the round's own screen for the list? Then nobody has to ask for it, and asking says
 * nothing about the one who asks. Tried from `minHeight` up; taken back before the paint if it overflows.
 */
function useRoom(minHeight: number, key: string): boolean {
  const tall = () => window.innerHeight >= minHeight;
  const [room, setRoom] = useState(tall);
  useEffect(() => {
    const again = () => setRoom(tall());
    window.addEventListener('resize', again);
    return () => window.removeEventListener('resize', again);
  }, [minHeight]);
  useLayoutEffect(() => {
    if (room && document.documentElement.scrollHeight > window.innerHeight + 1) setRoom(false);
  }, [room, key]);
  return room;
}

function LocationList({ items }: { items: readonly string[] }) {
  return (
    <ul class="loc-grid">
      {items.map((l) => (
        <li key={l} dir="auto">
          {l}
        </li>
      ))}
    </ul>
  );
}

/** What may have been dealt: the spy guesses from it, everybody else checks against it. */
export function LocationsSheet({ list, open, onClose }: { list: readonly string[]; open: boolean; onClose: () => void }) {
  const [q, setQ] = useState('');
  const key = searchKey(q);
  const shown = key ? list.filter((l) => searchKey(l).includes(key)) : list;
  return (
    <Sheet open={open} onClose={onClose} title={t('spy.game.round.locationsTitle')} wide>
      <p class="muted">{t('spy.game.round.locationsNote')}</p>
      {list.length > 40 && <SearchField value={q} onInput={setQ} placeholder={t('spy.game.round.searchLocation')} />}
      <LocationList items={shown} />
      {shown.length === 0 && <p class="muted">{t('spy.game.round.nothingFound')}</p>}
    </Sheet>
  );
}

function Recheck({ g, open, onClose }: { g: GameState; open: boolean; onClose: () => void }) {
  const near = g.near !== null;
  const texts = useRoundList(g);
  const room = useNoteRoom(g);
  return (
    <RecheckSheet
      open={open}
      onClose={onClose}
      players={g.players}
      faceOf={(i) => faceOf(cardFor(g, i), near)}
      round={g.id}
      texts={texts}
      odd={spyWord()}
      room={room}
      art={<CoverCrow />}
      title={t(near ? 'spy.game.round.recheckTitleNear' : 'spy.game.round.recheckTitle')}
      mine={t(near ? 'spy.game.round.myWord' : 'spy.game.round.myRole')}
      pad={t(near ? 'spy.game.card.openNear' : 'spy.game.card.open')}
      onCheck={(i) => {
        const cur = game.value;
        if (cur) setGame(recordCheck(cur, i));
      }}
    />
  );
}

/* ─────────────────────────── The end ─────────────────────────── */

/**
 * The two answers. Each lies closed and is turned over by its own guarded button, in any order: the
 * table caught somebody, or the spy has just named the location, or an innocent was voted out. An
 * answer is not on the page until it is open. With both open the light comes back.
 */
function Vote({ g, onMenu }: { g: GameState; onMenu: () => void }) {
  const [since] = useState(() => performance.now());
  const [peopleOpen, setPeopleOpen] = useState(false);
  const people = usePeople();
  const done = g.phase === 'reveal';
  const many = g.spies.length > 1;
  const spy = !!g.shownSpy || done;
  const place = !!g.shownPlace || done;
  // The last answer lay where the buttons of the end are now: a second tap on it must not start a new round.
  const doneAt = useRef<number | null>(null);
  if (done) doneAt.current ??= performance.now();
  const endAt = done ? doneAt.current! + HANDOVER_GUARD_MS : null;
  const again = () => {
    try {
      startGame();
    } catch (e) {
      toast(e instanceof GameError ? e.message : t('spy.game.reveal.againFailed'));
      resetTo({ name: 'spy/setup' });
    }
  };
  const leaveTo = (name: 'spy/home' | 'spy/setup') => {
    endGame();
    resetTo({ name });
  };
  const open = (which: 'spy' | 'place') => {
    haptic(18);
    update((x) => openAnswer(x, which));
  };
  const near = g.near !== null;
  const guess = near ? (many ? 'spy.game.vote.canGuessNearMany' : 'spy.game.vote.canGuessNear') : many ? 'spy.game.vote.canGuessMany' : 'spy.game.vote.canGuess';
  const heading = spy ? t(guess) : place ? t('spy.game.vote.placeFirst') : t(many ? 'spy.game.vote.titleMany' : 'spy.game.vote.title');

  return (
    <div class={done ? 'play finale is-done' : 'play finale'}>
      <div class="band">
        {done && <IconButton icon="back" label={t('spy.game.toHome')} class="band__start" onClick={() => leaveTo('spy/home')} />}
        <span class="band__meta" />
        {!done && <IconButton icon="more" label={t('spy.game.menu')} class="icon-btn--menu band__end" onClick={onMenu} />}
        {done && <FeedbackCorner game="spy" />}
      </div>

      {/* The title keeps its place when the answers are open, so the cards never move under a finger. */}
      <div class="finale__title">
        {!done && <h1 class="big">{heading}</h1>}
        {!spy && !place && <p class="lead">{t('spy.game.vote.pointAll')}</p>}
      </div>
      <CountingWire n={g.players.length} landed={g.players.map(() => true)} white={spy ? g.spies : []} />

      <div class="answers">
        <SpyAnswer names={g.spies.map((i) => g.players[i]!)} word={g.near} shown={spy} armAt={since + PASS_MIN_VIEW_MS} onOpen={() => open('spy')} />
        <PlaceAnswer location={g.location} set={g.moduleName} near={near} shown={place} armAt={since + PASS_MIN_VIEW_MS} onOpen={() => open('place')} />
      </div>

      <div class="dock">
        {done ? (
          <>
            <div class="pair">
              <GuardedButton armAt={endAt} class="btn btn--secondary" onTap={() => setPeopleOpen(true)}>
                {t('spy.game.reveal.people')}
              </GuardedButton>
              <GuardedButton armAt={endAt} class="btn btn--secondary" onTap={() => leaveTo('spy/setup')}>
                {t('spy.game.reveal.setup')}
              </GuardedButton>
            </div>
            <GuardedButton armAt={endAt} class="btn btn--primary btn--lg btn--block" onTap={again}>
              {t('spy.game.reveal.again')}
            </GuardedButton>
          </>
        ) : (
          !spy &&
          !place && (
            <GuardedButton armAt={since + HANDOVER_GUARD_MS} class="btn btn--secondary btn--block" onTap={() => update(backToTalk)}>
              {t('spy.game.vote.back')}
            </GuardedButton>
          )
        )}
      </div>
      <PeopleSheet {...people} open={peopleOpen} onClose={() => setPeopleOpen(false)} />
    </div>
  );
}

/** `word`: what the spy had on the card in «Схоже слово». */
export function SpyAnswer({ names, word, ...p }: AnswerProps & { names: readonly string[]; word?: string | null }) {
  return (
    <Answer {...p} word={names.length > 1 ? t('spy.game.vote.spies') : t('spy.game.vote.spy')} note={p.shown && word ? t('spy.game.vote.withWord', { word }) : undefined} aria={t('spy.game.vote.openSpy')}>
      {p.shown && <AnswerNames names={names} />}
    </Answer>
  );
}

export function PlaceAnswer({ location, set, near = false, ...p }: AnswerProps & { location: string; set: string; near?: boolean }) {
  return (
    <Answer {...p} word={t(near ? 'spy.game.vote.word' : 'spy.game.vote.place')} note={set && t('spy.game.reveal.fromSet', { name: set })} aria={t(near ? 'spy.game.vote.openWord' : 'spy.game.vote.openPlace')}>
      {p.shown && <AnswerWord text={location} />}
    </Answer>
  );
}
