/**
 * The explainer's screens (docs/concepts/11-tlumach.md §2.3, §2.4): the hand-over with the score and
 * the 3-second count, the word with its two buttons, the pause cover, and the shared last word.
 */
import { Fragment, type ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { Button, FitText, toast } from '../../../core/ui/components';
import { GuardedButton, HANDOVER_GUARD_MS } from '../../../core/ui/deal';
import { blip, endSignal, haptic, primeAudio } from '../../../core/ui/device';
import { keepFitted, largestSize } from '../../../core/ui/fit';
import { patchSettings, settings } from '../../../core/state/settings';
import { screenCaptured } from '../../../core/platform/platform';
import { t, tn, type TextKey } from '../../../core/i18n';
import { explainer, inHat, lastInHat, lastTakers, LAST_MS, NOBODY, reached, STAGES, teamNow, type Game } from '../logic/engine';
import { loadWords, retryWords, wordsState } from '../state/store';
import type { Table } from '../state/table';
import { nameSize, Race, useFontSize, type BandOf } from './parts';

const COUNT = 3;
const COUNT_STEP_MS = 800;
/** A double tap on «Почати хід» must not cancel its own count. */
const CANCEL_GUARD_MS = 450;
/** After the signal the buttons change under the thumb: a late «Вгадали» must not pick a team. */
const LAST_GUARD_MS = 600;
/** Seconds that tick before the end. */
const TICKS = 5;

/** Bumped when the time runs out: the whole screen turns cream for a moment (Game.tsx). */
export const flash = signal(0);

/** The time is up: of the turn, loud enough for the whole table; of the shared last word, shorter. */
function signalEnd(table: Table): void {
  flash.value++;
  const g = table.play.value;
  if (g?.phase === 'last' && g.turn!.hidden) {
    blip('end');
    haptic([260, 90, 260]);
  } else endSignal();
}

/* ─────────────────────────── Before a turn ─────────────────────────── */

interface ReadyProps {
  g: Game;
  band: BandOf;
  /** «Почати хід» and the count; false when no turn can start now. */
  start: () => boolean;
  /** A tap on the name of whoever explains calls the next person. */
  onPerson?: () => void;
  /**
   * In a room: how whoever explains is said («Пояснюєш ти»), and what stands in the place of the button on
   * the phones of those who listen. The rule has nobody looking over a shoulder.
   */
  online?: { who: string; dock?: ComponentChildren; /** The team of this phone, −1 without one. */ team: number };
}

export function Ready({ g, band, start, onPerson, online }: ReadyProps) {
  const [armAt, setArmAt] = useState(() => performance.now() + HANDOVER_GUARD_MS);
  const [count, setCount] = useState<number | null>(null);
  const since = useRef(0);
  const team = g.teams[teamNow(g)]!;
  const state = wordsState.value;
  const size = useFontSize(nameSize);

  /** Back to the hand-over, with «Почати хід» guarded again: the cancelling tap may be a double one. */
  const cancel = () => {
    setArmAt(performance.now() + HANDOVER_GUARD_MS);
    setCount(null);
  };
  const begin = () => {
    if (screenCaptured.value) {
      toast(t('core.common.recordingBlocked'));
      return;
    }
    primeAudio();
    since.current = performance.now();
    setCount(COUNT);
    blip('tick');
    haptic(10);
  };
  useEffect(() => {
    if (count === null) return;
    const tm = setTimeout(() => {
      if (count > 1) {
        setCount(count - 1);
        blip('tick');
      } else {
        if (start()) haptic(18);
        else cancel();
      }
    }, COUNT_STEP_MS);
    // The same three signs of a lost screen that cover a word (Game.tsx).
    const hidden = () => {
      if (document.visibilityState === 'hidden') cancel();
    };
    window.addEventListener('blur', cancel);
    window.addEventListener('pagehide', cancel);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      clearTimeout(tm);
      window.removeEventListener('blur', cancel);
      window.removeEventListener('pagehide', cancel);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [count]);

  if (count !== null) {
    return (
      <button
        type="button"
        class="tl-count"
        onClick={() => {
          if (performance.now() - since.current > CANCEL_GUARD_MS) cancel();
        }}
      >
        <span class="tl-count__what">{t('tlumach.ready.turnScreen')}</span>
        <span class="tl-count__n" key={count} aria-hidden="true">
          {count}
        </span>
        <span class="note">{t('tlumach.ready.cancelCount')}</span>
      </button>
    );
  }

  const first = g.round === 1;
  /** The hat has just been filled: the table hears in full what is allowed from now on. */
  const opening = g.hat !== null && g.hat.left.length === g.hat.words.length;
  let rule = first ? t(online ? 'tlumach.online.rule' : 'tlumach.ready.rule') : null;
  // «Суперники в екран не дивляться» has no sense where everybody has a phone of their own.
  if (g.hat) rule = online && opening && g.hat.stage === 0 ? t('tlumach.online.hatRule') : t(`tlumach.hat.${opening ? 'rule' : 'again'}${g.hat.stage + 1}` as TextKey);
  const best = Math.max(...g.scores);
  /** Where the game stands, when it is not simply going on. */
  const standing = g.hat
    ? tn('tlumach.hat.left', inHat(g).length, { stage: g.hat.stage + 1, stages: STAGES })
    : g.extra
      ? t('tlumach.ready.extra')
      : reached(g)
        ? tn('tlumach.ready.reached', best, { bare: true })
        : null;
  const person = explainer(g);
  const [before, after] = (online?.who ?? t('tlumach.ready.explains')).split('{value}');
  const said =
    after === undefined ? (
      <b>{before}</b>
    ) : (
      <>
        {before}
        <b dir="auto">{person}</b>
        {after}
      </>
    );
  return (
    <div class={(g.hat ? opening : !g.back && first && g.pos === 0) ? 'play tl-ready is-start' : 'play tl-ready'}>
      {band('')}
      <div class="tl-main">
        <div class="tl-ready__who">
          <h1 class="tl-ready__h">
            {t(online?.team === teamNow(g) ? 'tlumach.online.turnMine' : 'tlumach.ready.turnOf')}{' '}
            <span class="tl-ready__name">
              <FitText text={team} max={size} min={30} />
            </span>
          </h1>
          {person !== null &&
            (onPerson ? (
              <button type="button" class="say tl-ready__person" aria-label={t('tlumach.ready.explainsNext', { name: person })} onClick={onPerson}>
                {said}
              </button>
            ) : (
              <p class="say say--plain tl-ready__person">{said}</p>
            ))}
          {person === null && (first || !g.hat) && <p class="lead tl-ready__take">{t(first ? 'tlumach.ready.take' : 'tlumach.ready.rotate')}</p>}
          {standing && <p class="lead tl-ready__state">{standing}</p>}
          {rule && <p class={g.hat ? 'lead tl-ready__rule is-hat' : 'lead tl-ready__rule'}>{rule}</p>}
        </div>
        <Race g={g} next mine={online?.team} />
      </div>
      <div class="dock">
        {online?.dock ?? (
          <>
            {!settings.value.sound && (
              <Button kind="ghost" onClick={() => patchSettings({ sound: true })}>
                {t('tlumach.ready.soundOff')}
              </Button>
            )}
            {state === 'failed' ? (
              <>
                <p class="note">{t('tlumach.words.failed')}</p>
                <Button kind="primary" block onClick={retryWords}>
                  {t('tlumach.words.retry')}
                </Button>
              </>
            ) : (
              <GuardedButton armAt={state === 'ready' ? armAt : null} class="btn btn--primary btn--block" onTap={begin}>
                <span class="btn__label">{state === 'ready' ? t('tlumach.ready.start') : t('tlumach.setup.loading')}</span>
              </GuardedButton>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/* ─────────────────────────── The word ─────────────────────────── */

/** Big enough to read at arm's length, and no bigger: a short word must not carry across a room. */
const wordSize = () => Math.round(Math.min(150, Math.max(68, Math.min(window.innerWidth, window.innerHeight) * 0.225)));

/** «робити з мухи слона» → «робити», «з мухи», «слона». */
function pairs(phrase: string): string[] {
  const out: string[] = [];
  let short = '';
  for (const w of phrase.split(' ')) {
    if (w.length <= 2 && !short) short = w;
    else {
      out.push(short ? `${short} ${w}` : w);
      short = '';
    }
  }
  return short ? [...out, short] : out;
}

/**
 * FitText for a word of the game. A preposition stays on the line of its noun («робити / з мухи / слона»);
 * the text itself is not touched, so what is on screen is what is in the list.
 */
function BigWord({ word, max }: { word: string; max: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const box = el.parentElement!;
    return keepFitted(box, () =>
      largestSize(26, max, 2, (size) => {
        el.style.fontSize = `${size}px`;
        return el.scrollWidth <= box.clientWidth + 1 && el.scrollHeight <= box.clientHeight + 1;
      }),
    );
  }, [word, max]);
  return (
    <span ref={ref} class="fit" dir="auto">
      {pairs(word).map((part, i) => (
        <Fragment key={i}>
          {i > 0 && ' '}
          {part.includes(' ') ? <span class="tl-word__pair">{part}</span> : part}
        </Fragment>
      ))}
    </span>
  );
}

function Word({ word }: { word: string }) {
  const max = useFontSize(wordSize);
  // Labelled but never announced by itself: a screen reader would tell the team the answer.
  return (
    <div class="tl-word" role="group" aria-label={t('tlumach.turn.word', { word })} tabIndex={0}>
      <div class="tl-word__box" key={word} aria-hidden="true">
        <BigWord word={word} max={max} />
      </div>
    </div>
  );
}

/** Seconds left, refreshed by the running clock; plays the last ticks and the end. */
function useClock({ msLeft, tick }: Pick<Table, 'msLeft' | 'tick'>, running: boolean, ticks: boolean, onEnd: () => void): number {
  const [sec, setSec] = useState(() => Math.ceil(msLeft() / 1000));
  const last = useRef(sec);
  useEffect(() => {
    const read = () => {
      const s = Math.ceil(msLeft() / 1000);
      if (s !== last.current) {
        last.current = s;
        setSec(s);
        if (ticks && s > 0 && s <= TICKS) blip('tick');
      }
    };
    read();
    if (!running) return;
    const id = setInterval(() => {
      if (tick()) onEnd();
      else read();
    }, 100);
    return () => clearInterval(id);
  }, [running]);
  return sec;
}

/**
 * The time as a level: a lighter blue that fills the screen and sinks to nothing, so it is felt while
 * the eyes are on the word, and seen from across the table. It moves towards the next second evenly.
 */
export function Tide({ sec, total, running }: { sec: number; total: number; running: boolean }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const level = Math.max(0, on && running ? sec - 1 : sec) / total;
  return <div class="tide" aria-hidden="true" style={{ transform: `translateY(${((1 - level) * 100).toFixed(2)}%)` }} />;
}

/** `corner`: what stands at the end of the band while a word is on screen (a room's code). */
export function TurnView({ g, table, band, corner }: { g: Game; table: Table; band: BandOf; corner?: ComponentChildren }) {
  const turn = g.turn!;
  const sec = useClock(table, !turn.hidden, true, () => signalEnd(table));
  const answer = (m: 'ok' | 'skip') => {
    const r = table.give(m);
    if (r === 'time') signalEnd(table);
    if (r !== 'done') return;
    blip(m === 'ok' ? 'yes' : 'no');
    haptic(m === 'ok' ? 14 : [14, 60, 14]);
  };
  // Pause has its own sound: thinking behind the pause should be heard.
  const pause = () => {
    if (table.pause()) blip('pause');
  };
  if (turn.hidden) return <Covered table={table} band={band} sec={sec} total={g.cfg.sec} />;
  return (
    <div class="play tl-turn">
      <Tide sec={sec} total={g.cfg.sec} running />
      <div class="band">
        <button type="button" class="chip tl-pause" onClick={pause}>
          <PauseGlyph />
          {t('tlumach.turn.pause')}
        </button>
        <Clock sec={sec} last={sec <= TICKS} />
        <span class="visually-hidden" aria-live="polite">
          {sec === 10 ? t('tlumach.turn.secondsLeft', { n: 10 }) : ''}
        </span>
        {corner}
      </div>
      <Word word={turn.cur} />
      <div class="dock tl-answers">
        <button type="button" class="btn btn--block tl-answer--skip" disabled={lastInHat(g)} onClick={() => answer('skip')}>
          <span class="btn__label">
            {t('tlumach.turn.skip')}
            {g.cfg.penalty && <span class="btn__count">{t('tlumach.turn.minus')}</span>}
          </span>
        </button>
        <button type="button" class="btn btn--primary btn--block tl-answer--ok" onClick={() => answer('ok')}>
          <span class="btn__label">{t('tlumach.turn.ok')}</span>
        </button>
      </div>
    </div>
  );
}

export function Clock({ sec, last }: { sec: number; last?: boolean }) {
  return (
    <span class={last ? 'tl-clock is-last' : 'tl-clock'} role="timer" aria-label={t('tlumach.turn.secondsLeft', { n: sec })}>
      {/* A new figure for every one of the last seconds, so each of them beats. */}
      <span key={last ? sec : 'n'}>{sec}</span>
    </span>
  );
}

const PauseGlyph = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M8.5 5.5v13M15.5 5.5v13" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" />
  </svg>
);

function Covered({ table, band, sec, total }: { table: Table; band: BandOf; sec: number; total: number }) {
  const [armAt] = useState(() => performance.now() + HANDOVER_GUARD_MS);
  const state = wordsState.value;
  useEffect(() => {
    void loadWords();
  }, []);
  const go = () => {
    if (screenCaptured.value) {
      toast(t('core.common.recordingBlocked'));
      return;
    }
    primeAudio();
    if (table.resumeTurn()) haptic(18);
  };
  return (
    <div class="play tl-covered">
      <Tide sec={sec} total={total} running={false} />
      {band('')}
      <div class="tl-covered__body">
        <h1 class="big">{t('tlumach.turn.covered')}</h1>
        <p class="lead">{t('tlumach.turn.coveredNote')}</p>
        <p class="timer__digits" role="timer" aria-label={t('tlumach.turn.secondsLeft', { n: sec })}>
          {sec}
        </p>
      </div>
      <div class="dock">
        {state === 'failed' ? (
          <Button kind="primary" block onClick={retryWords}>
            {t('tlumach.words.retry')}
          </Button>
        ) : (
          <GuardedButton armAt={state === 'ready' ? armAt : null} class="btn btn--primary btn--block" onTap={go}>
            <span class="btn__label">{state === 'ready' ? t('tlumach.turn.resume') : t('tlumach.setup.loading')}</span>
          </GuardedButton>
        )}
      </div>
    </div>
  );
}

/* ─────────────────────────── The shared last word ─────────────────────────── */

export function LastWord({ g, table, corner }: { g: Game; table: Table; corner?: ComponentChildren }) {
  const [armAt] = useState(() => performance.now() + LAST_GUARD_MS);
  const turn = g.turn!;
  const sec = useClock(table, !turn.hidden, false, () => signalEnd(table));
  const own = teamNow(g);
  // One team may guess: the question is «did they», not «who».
  const alone = g.cfg.lastWord === 'own';
  const title = <h1 class="tl-last__title">{t(alone ? 'tlumach.last.titleOwn' : 'tlumach.last.title')}</h1>;
  return (
    <div class={turn.hidden ? 'play tl-last is-who' : 'play tl-last'}>
      {!turn.hidden && <Tide sec={sec} total={LAST_MS / 1000} running />}
      <div class="band">
        {!turn.hidden && (
          <>
            {!corner && title}
            <Clock sec={sec} />
          </>
        )}
        {corner}
      </div>
      {turn.hidden ? (
        <h1 class="big tl-last__who">{t(alone ? 'tlumach.last.whoOwn' : 'tlumach.last.who')}</h1>
      ) : (
        <div class="tl-last__stage">
          {/* With a room's code in the band the title has a line of its own. */}
          {corner && title}
          <Word word={turn.cur} />
        </div>
      )}
      <div class="dock takers">
        {lastTakers(g).map((i) => (
          <GuardedButton
            key={i}
            armAt={armAt}
            class={i === own ? 'taker is-own' : 'taker'}
            onTap={() => {
              if (table.giveLast(i)) blip('yes');
            }}
          >
            <span dir="auto">{alone ? t('tlumach.last.yes') : g.teams[i]}</span>
          </GuardedButton>
        ))}
        <GuardedButton armAt={armAt} class="taker taker--none" onTap={() => table.giveLast(NOBODY)}>
          {t(alone ? 'tlumach.last.no' : 'tlumach.last.nobody')}
        </GuardedButton>
      </div>
    </div>
  );
}
