/**
 * «Зайвий художник» in play (route artist/game): the deal, the drawing, the talk, the two answers. The
 * phases are the engine's; here are the screens, the ⋯ menu and what «back» means in each of them.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { Button, Dialog, FitText, IconButton, Screen, Sheet, toast } from '../../../core/ui/components';
import { GuardedButton, HANDOVER_GUARD_MS, PASS_MIN_VIEW_MS, PassButton } from '../../../core/ui/deal';
import { Answer, AnswerNames, AnswerWord } from '../../../core/ui/answer';
import { auditList, PassRound, RecheckSheet } from '../../../core/ui/pass-round';
import { Course, type CourseOf } from '../../../core/ui/course';
import { PeopleSheet } from '../../../core/ui/people';
import type { CardFace } from '../../../core/ui/role-card';
import { haptic, useWakeLock } from '../../../core/ui/device';
import { justDrew } from '../../../core/ui/pen';
import { navigate, resetTo, route } from '../../../core/ui/nav';
import { inSentence, t, tn } from '../../../core/i18n';
import { HenCut } from '../drawings';
import { PencilStrip, Tally } from '../pencils';
import {
  addLine,
  backToTalk,
  callVote,
  dealNext,
  drawerNow,
  drawerOf,
  finish,
  isOdd,
  linesInAll,
  looksAgain,
  mayFinish,
  MIN_PLAYERS,
  openAnswer,
  recordCheck,
  recordOpen,
  skipTurn,
  takeBack,
  turnOrder,
  type Game,
} from '../logic/engine';
import { lineAt, type Points } from '../../../core/logic/line';
import { PENCILS } from '../logic/pencils';
import { endGame, game, nameSeat, setup, step } from '../state/store';
import { Paper, type Hand } from './Paper';
import { deal, usePeople } from './Setup';
import { FeedbackCorner, FeedbackItem } from '../../../core/ui/feedback';

/* ─────────────────────────── Shell ─────────────────────────── */

type Layer = null | 'menu' | 'card' | 'redeal' | 'people';
/** Opened by ⋯ and by «back» (the guard below is installed before the screen is). */
const layer = signal<Layer>(null);

export function artistBackGuard(): boolean {
  const g = game.value;
  if (route.value.name !== 'artist/game' || !g || g.phase === 'end') return true;
  if (justDrew()) return false;
  window.dispatchEvent(new Event('blur')); // hides an open card, and a press that is about to open one
  layer.value = 'menu';
  return false;
}

const openMenu = () => (layer.value = 'menu');
const close = () => (layer.value = null);

export function GameScreen() {
  const g = game.value;
  const people = usePeople();
  useWakeLock(!!g && g.phase !== 'end');
  useEffect(
    () => () => {
      close();
      // A finished drawing is not kept: the start screen offers a new one.
      if (game.value?.phase === 'end') endGame();
    },
    [],
  );
  useEffect(() => window.scrollTo(0, 0), [g?.phase]);

  if (!g) {
    return (
      <Screen name="artist-game" game="artist" stage>
        <div class="play">
          <div class="band" />
          <h1 class="big">{t('artist.menu.ended')}</h1>
          <div class="dock">
            <Button kind="primary" block onClick={() => resetTo({ name: 'artist/home' })}>
              {t('artist.menu.toHome')}
            </Button>
          </div>
        </div>
      </Screen>
    );
  }

  const redeal = () => {
    close();
    toast(deal() ? t('artist.menu.redealt') : t('artist.setup.tooFew', { min: MIN_PLAYERS }));
  };

  return (
    <Screen name="artist-game" game="artist" stage bright={g.phase === 'end'} class={g.phase === 'deal' ? undefined : 'screen--drawing'}>
      {g.phase === 'deal' && <Deal g={g} key={`${g.id}-${g.dealIdx}`} />}
      {g.phase === 'draw' && <Draw g={g} key={g.id} />}
      {g.phase === 'talk' && <Talk g={g} />}
      {(g.phase === 'vote' || g.phase === 'end') && <Vote g={g} key={g.id} />}
      <Menu g={g} />
      <Recheck g={g} />
      <Dialog
        open={layer.value === 'redeal'}
        title={t('artist.menu.redealTitle')}
        onClose={close}
        actions={[
          { label: t('artist.menu.redeal'), kind: 'primary', onClick: redeal },
          { label: t('artist.menu.cancel'), kind: 'secondary', onClick: close },
        ]}
      >
        <p>{t('artist.menu.redealText')}</p>
      </Dialog>
      {/* From the ⋯ menu a new deal follows; at the end the change waits for «Ще раунд». */}
      <PeopleSheet {...people} open={layer.value === 'people'} onClose={close} action={g.phase === 'end' ? undefined : { label: t('artist.menu.redeal'), onClick: redeal }} />
    </Screen>
  );
}

function Menu({ g }: { g: Game }) {
  const drawing = g.phase === 'draw' || g.phase === 'talk';
  return (
    <Sheet open={layer.value === 'menu'} onClose={close} title={t('artist.menu.title')}>
      <div class="menu-list">
        {drawing && (
          <Button block onClick={() => (layer.value = 'card')}>
            {t('artist.menu.myCard')}
          </Button>
        )}
        {drawing && g.lines.length > 0 && (
          <Button
            block
            onClick={() => {
              close();
              if (step(takeBack)) toast(t('artist.menu.takenBack', { name: game.value!.players[drawerNow(game.value!)!]! }));
            }}
          >
            {t('artist.menu.takeBack')}
          </Button>
        )}
        {mayFinish(g) && (
          <Button
            block
            onClick={() => {
              close();
              step(finish);
            }}
          >
            {t('artist.menu.talkNow')}
          </Button>
        )}
        {g.phase === 'draw' && (
          <Button
            block
            onClick={() => {
              close();
              step(skipTurn);
            }}
          >
            {t('artist.menu.skip')}
          </Button>
        )}
        <Button block onClick={() => (layer.value = 'redeal')}>
          {t('artist.menu.redeal')}
        </Button>
        <Button block onClick={() => (layer.value = 'people')}>
          {t('artist.menu.people')}
        </Button>
        <FeedbackItem game="artist" onClose={close} />
        <Button block onClick={() => resetTo({ name: 'artist/home' })}>
          {t('artist.menu.exit')}
        </Button>
      </div>
    </Sheet>
  );
}

/* ─────────────────────────── The cards ─────────────────────────── */

/** What a card says to an odd one, or to somebody who knows the word. */
export function face(odd: boolean, word: string, theme: string): CardFace {
  return {
    word: odd ? t('artist.card.odd') : word,
    note: t('artist.card.theme', { theme: inSentence(theme) }),
    hint: t(odd ? 'artist.card.hintOdd' : 'artist.card.hintKnows'),
  };
}

const faceOf = (g: Game, i: number) => face(isOdd(g, i), g.word, g.theme);

function Deal({ g }: { g: Game }) {
  const i = g.dealIdx;
  const mine = useMemo(() => faceOf(g, i), [g.id, i]);
  return (
    <PassRound
      round={g.id}
      players={g.players}
      idx={i}
      seen={g.opens[i]! > 0}
      face={mine}
      texts={g.texts}
      odd={t('artist.card.odd')}
      art={<HenCut />}
      count={<PencilStrip n={g.players.length} up={(seat) => seat < i} />}
      canName={!setup.value.useNames}
      words={{
        open: t('artist.card.open'),
        hidden: t('artist.card.hidden'),
        again: t('artist.card.again'),
        passAria: (name) => t('artist.card.passAria', { name }),
        hideAria: t('artist.card.hideAria'),
      }}
      onOpen={() => step((x) => recordOpen(x, i))}
      onPass={() => step(dealNext)}
      onName={(name) => nameSeat(i, name)}
      onMenu={openMenu}
    />
  );
}

function Recheck({ g }: { g: Game }) {
  return (
    <RecheckSheet
      open={layer.value === 'card'}
      onClose={close}
      players={g.players}
      faceOf={(i) => faceOf(g, i)}
      round={g.id}
      texts={g.texts}
      odd={t('artist.card.odd')}
      art={<HenCut />}
      title={t('artist.menu.whose')}
      mine={t('artist.menu.myCard')}
      pad={t('artist.card.open')}
      onCheck={(i) => step((x) => recordCheck(x, i))}
    />
  );
}

/* ─────────────────────────── The drawing ─────────────────────────── */

/** The sheet ignores the hand this long after the phone is passed. */
const SHEET_GUARD_MS = 500;
/** … and the buttons this long after the line: the finger that drew it may land on one. */
const LINE_GUARD_MS = 250;

type Table = Parameters<typeof linesInAll>[0];
/** Who has drawn, whose line it is and who is next, to the last line of the drawing. */
export const courseOf = (g: Table, onFinish?: () => void): CourseOf => ({
  title: t('core.course.people'),
  steps: Array.from({ length: linesInAll(g) }, (_, k) => ({ label: g.players[drawerOf(g, k)]! })),
  now: g.lines.length,
  onFinish: mayFinish(g) ? onFinish : undefined,
  finishLabel: t('artist.menu.talkNow'),
});

/** The theme is public, and so is how far the drawing has come. */
function Band({ text, course, children }: { text: string; course?: CourseOf; children?: ComponentChildren }) {
  return (
    <div class="band">
      {course ? <Course of={course} said={text} /> : <span class="band__meta">{text}</span>}
      {children ?? <IconButton icon="more" label={t('artist.menu.title')} class="icon-btn--menu band__end" onClick={openMenu} />}
    </div>
  );
}

/**
 * The line of this turn, until it is passed. It belongs to its turn, not to its number: after a hand-over,
 * a skip or a step back there is none. `online`: nobody hands the phone over, so the sheet never sleeps,
 * and a line keeps `most` points.
 */
export function useDraft(k: number, online?: { most: number }): { hand: Hand; line: Points | null; /** When it can be passed or erased. */ armAt: number | null; erase: () => void } {
  const turn = useRef({ k: -1, at: 0 });
  if (turn.current.k !== k) turn.current = { k, at: performance.now() };
  const [draft, setDraft] = useState<{ turn: object; line: Points; at: number } | null>(null);
  const mine = draft?.turn === turn.current ? draft : null;
  return {
    hand: { armAt: online ? 0 : turn.current.at + SHEET_GUARD_MS, draft: mine?.line ?? null, most: online?.most, onDraft: (line) => setDraft(line && { turn: turn.current, line, at: performance.now() }) },
    line: mine?.line ?? null,
    armAt: mine && mine.at + LINE_GUARD_MS,
    erase: () => setDraft(null),
  };
}

function Draw({ g }: { g: Game }) {
  const k = g.lines.length;
  const seat = drawerOf(g, k);
  const last = k === linesInAll(g) - 1;
  const { hand, line, armAt, erase } = useDraft(k);

  const pass = () => {
    haptic(8);
    if (line) step((x) => (x.lines.length === k ? addLine(x, line) : x));
  };

  return (
    <div class="play art art--draw">
      <Band text={t('artist.draw.count', { theme: g.theme, n: k + 1, total: linesInAll(g) })} course={courseOf(g, () => step(finish))} />
      <h1 class="art__who">
        {g.theme}. {t('artist.draw.who')}{' '}
        <span class="art__name" dir="auto">
          <FitText text={g.players[seat]!} max={84} min={28} />
        </span>
      </h1>
      <div class="art__stage">
        <Paper g={g} now={seat} hand={hand} />
        {k === 0 && !line && <p class="art__hint">{t('artist.draw.hint')}</p>}
      </div>
      <div class="dock art__dock">
        <GuardedButton armAt={armAt} class="btn btn--secondary" onTap={erase}>
          {t('artist.draw.erase')}
        </GuardedButton>
        <PassButton
          armAt={armAt}
          word={t(last ? 'artist.draw.finish' : 'artist.draw.pass')}
          sub={last ? t('artist.draw.finishSub') : t('artist.draw.passSub', { name: g.players[drawerOf(g, k + 1)]! })}
          aria={last ? `${t('artist.draw.finish')} ${t('artist.draw.finishSub')}` : t('artist.draw.passAria', { name: g.players[drawerOf(g, k + 1)]! })}
          onPass={pass}
        />
      </div>
    </div>
  );
}

/* ─────────────────────────── The talk ─────────────────────────── */

/** The players as slips of paper, in the order they draw, each underlined with its own pencil. */
export function Slips({ g, only, onPick, count, me }: { g: Game; /** In a room: the seat of this phone. */ me?: number; /** The ones whose lines are in colour; null = everybody. */ only: readonly number[] | null; onPick: (seat: number) => void; /** Votes, once they are counted. */ count?: (seat: number) => number | undefined }) {
  return (
    <div class="art__names" role="group" aria-label={t('artist.talk.names')}>
      {turnOrder(g).map((i) => {
        const lines = g.lines.filter((l, k) => l.length && drawerOf(g, k) === i).length;
        const votes = count?.(i);
        return (
          <button
            type="button"
            key={i}
            class={['art-slip', votes !== undefined && 'art-slip--counted', only && !only.includes(i) && 'is-faded'].filter(Boolean).join(' ')}
            style={{ '--pencil': PENCILS[i] } as never}
            aria-pressed={!!only?.includes(i)}
            aria-label={votes === undefined ? t('artist.talk.slip', { name: g.players[i]!, lines: tn('artist.draw.lines', lines) }) : t('artist.online.slip', { name: g.players[i]!, votes: tn('artist.online.votes', votes) })}
            onClick={() => onPick(i)}
          >
            <span dir="auto">{g.players[i]}</span>
            {i === me && <small>{t('core.online.youMark')}</small>}
            {!!votes && <Tally n={votes} />}
          </button>
        );
      })}
    </div>
  );
}

/** «Чия це лінія?»: a tap on a line or on a name leaves only that player's lines in colour. */
function Talk({ g }: { g: Game }) {
  const [since] = useState(() => performance.now());
  const [seat, setSeat] = useState<number | null>(null);
  const looks = auditList(looksAgain(g));
  const pick = (i: number | null) => setSeat(i === seat ? null : i);
  return (
    <div class="play art art--talk">
      <Band text={g.theme} />
      <div class="art__title">
        <h1 class="big">{t(g.odd.length > 1 ? 'artist.talk.titleMany' : 'artist.talk.title')}</h1>
        <p class="note">{t('artist.talk.note')}</p>
      </div>
      <div class="art__stage">
        <Paper
          g={g}
          only={seat === null ? null : [seat]}
          onTap={(x, y) => {
            const k = lineAt(g.lines, x, y);
            pick(k === null ? null : drawerOf(g, k));
          }}
        />
      </div>
      <Slips g={g} only={seat === null ? null : [seat]} onPick={pick} />
      {looks && <p class="note art__looks">{t('artist.talk.looks', { list: looks })}</p>}
      <div class="dock">
        {/* It lies where «Готово» was. */}
        <GuardedButton armAt={since + HANDOVER_GUARD_MS} class="btn btn--primary btn--block" onTap={() => step(callVote)}>
          {t('artist.talk.vote')}
        </GuardedButton>
      </div>
    </div>
  );
}

/* ─────────────────────────── The end ─────────────────────────── */

/**
 * On three everybody points. Two answers lie closed and are opened in any order; with both open the
 * light comes back, the drawing is made again, and only the odd one's lines stay in colour.
 */
function Vote({ g }: { g: Game }) {
  const [since] = useState(() => performance.now());
  const [replay, setReplay] = useState(1);
  const done = g.phase === 'end';
  const many = g.odd.length > 1;
  const odd = g.shownOdd || done;
  const word = g.shownWord || done;
  // The last answer may have lain where the buttons of the end are now.
  const doneAt = useRef<number | null>(null);
  if (done) doneAt.current ??= performance.now();
  const endAt = done ? doneAt.current! + HANDOVER_GUARD_MS : null;
  const open = (which: 'odd' | 'word') => {
    haptic(18);
    step((x) => openAnswer(x, which));
  };
  const setUp = () => {
    endGame();
    resetTo({ name: 'artist/home' });
    navigate({ name: 'artist/setup' });
  };
  const title = done
    ? t(many ? 'artist.end.titleMany' : 'artist.end.title')
    : odd
      ? t(many ? 'artist.vote.canGuessMany' : 'artist.vote.canGuess')
      : word
        ? t(many ? 'artist.vote.wordFirstMany' : 'artist.vote.wordFirst')
        : t(many ? 'artist.vote.titleMany' : 'artist.vote.title');

  return (
    <div class={done ? 'play art art--vote is-done' : 'play art art--vote'}>
      {done ? (
        <div class="band">
          <IconButton
            icon="back"
            label={t('artist.menu.toHome')}
            class="band__start"
            onClick={() => {
              endGame();
              resetTo({ name: 'artist/home' });
            }}
          />
          <span class="band__meta">{g.theme}</span>
          <IconButton icon="refresh" label={t('artist.end.replay')} class="band__end" onClick={() => setReplay(replay + 1)} />
          <FeedbackCorner game="artist" />
        </div>
      ) : (
        <Band text={g.theme} />
      )}
      {/* Two lines are kept for it, so nothing moves when it changes. */}
      <div class="art__title">
        <h1 class="big">{title}</h1>
      </div>
      <div class="art__stage">
        <Paper g={g} only={odd ? g.odd : null} replay={done ? replay : 0} />
      </div>
      <div class="art-answers">
        <Answer word={t(many ? 'artist.vote.oddMany' : 'artist.vote.odd')} aria={t('artist.vote.openOdd')} shown={odd} armAt={since + PASS_MIN_VIEW_MS} onOpen={() => open('odd')}>
          {odd && <AnswerNames names={g.odd.map((i) => g.players[i]!)} max={44} />}
        </Answer>
        <Answer word={t('artist.vote.word')} aria={t('artist.vote.openWord')} shown={word} armAt={since + PASS_MIN_VIEW_MS} onOpen={() => open('word')}>
          {word && <AnswerWord text={g.word} max={44} min={16} />}
        </Answer>
      </div>
      <div class="dock">
        {done ? (
          <>
            <div class="pair">
              <GuardedButton armAt={endAt} class="btn btn--secondary" onTap={() => (layer.value = 'people')}>
                {t('artist.end.people')}
              </GuardedButton>
              <GuardedButton armAt={endAt} class="btn btn--secondary" onTap={setUp}>
                {t('artist.end.setup')}
              </GuardedButton>
            </div>
            <GuardedButton
              armAt={endAt}
              class="btn btn--primary btn--block"
              onTap={() => {
                if (!deal()) setUp();
              }}
            >
              {t('artist.end.again')}
            </GuardedButton>
          </>
        ) : (
          <GuardedButton armAt={odd || word ? null : since + HANDOVER_GUARD_MS} class="btn btn--secondary btn--block" onTap={() => step(backToTalk)}>
            {t('artist.vote.back')}
          </GuardedButton>
        )}
      </div>
    </div>
  );
}
