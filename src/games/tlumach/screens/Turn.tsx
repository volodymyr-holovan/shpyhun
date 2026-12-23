/**
 * The explainer's screens (docs/concepts/11-tlumach.md §2.3, §2.4): the hand-over with the score and
 * the 3-second count, the word with its two buttons, the pause cover, and the shared last word.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { Button, FitText, IconButton, toast } from '../../../core/ui/components';
import { GuardedButton, HANDOVER_GUARD_MS } from '../../../core/ui/deal';
import { blip, haptic, primeAudio } from '../../../core/ui/device';
import { patchSettings, settings } from '../../../core/state/settings';
import { screenCaptured } from '../../../core/platform/platform';
import { t, tn } from '../../../core/i18n';
import { lastTakers, NOBODY, reached, teamNow, type Game } from '../logic/engine';
import { give, giveLast, loadWords, msLeft, pause, resumeTurn, retryWords, startTurn, tick, wordsState } from '../state/store';
import { Scores } from './parts';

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

function signalEnd(): void {
  flash.value++;
  blip('end');
  haptic([260, 90, 260, 90, 420]);
}

/** Pause with its own sound: thinking behind the pause should be heard. */
export function pauseTurn(): void {
  if (pause()) blip('pause');
}

/* ─────────────────────────── Before a turn ─────────────────────────── */

export function Ready({ g, onMenu }: { g: Game; onMenu: () => void }) {
  const [armAt, setArmAt] = useState(() => performance.now() + HANDOVER_GUARD_MS);
  const [count, setCount] = useState<number | null>(null);
  const since = useRef(0);
  const team = g.teams[teamNow(g)]!;
  const state = wordsState.value;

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
    primeAudio(true);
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
        if (startTurn()) haptic(18);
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
      <div class="tl-screen tl-counting">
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
          <span class="tl-count__cancel">{t('tlumach.ready.cancelCount')}</span>
        </button>
      </div>
    );
  }

  const first = g.round === 1;
  const best = Math.max(...g.scores);
  return (
    <div class="tl-screen tl-ready">
      <div class="tl-band">
        <span class="tl-band__meta">{g.extra ? t('tlumach.ready.extra') : reached(g) ? tn('tlumach.ready.reached', best, { bare: true }) : ''}</span>
        <IconButton icon="more" label={t('tlumach.menu.open')} class="tl-band__end" onClick={onMenu} />
      </div>
      <div class="tl-ready__body">
        <div class="tl-ready__who">
          <p class="tl-label">{t('tlumach.ready.turnOf')}</p>
          <h1 class="tl-ready__name">
            <FitText text={team} max={76} min={30} />
          </h1>
          {first ? (
            <>
              <p class="tl-ready__take">{t('tlumach.ready.take')}</p>
              <p class="tl-note">{t('tlumach.ready.rule')}</p>
            </>
          ) : (
            <p class="tl-note">{t('tlumach.ready.rotate')}</p>
          )}
        </div>
        <Scores g={g} current />
      </div>
      <div class="tl-dock">
        {!settings.value.sound && (
          <button type="button" class="tl-link tl-link--center" onClick={() => patchSettings({ sound: true })}>
            {t('tlumach.ready.soundOff')}
          </button>
        )}
        {state === 'failed' ? (
          <>
            <p class="tl-note">{t('tlumach.words.failed')}</p>
            <Button kind="primary" size="lg" block onClick={retryWords}>
              {t('tlumach.words.retry')}
            </Button>
          </>
        ) : (
          <GuardedButton armAt={state === 'ready' ? armAt : null} class="btn btn--primary btn--lg btn--block" onTap={begin}>
            <span class="btn__label">{state === 'ready' ? t('tlumach.ready.start') : t('tlumach.setup.loading')}</span>
          </GuardedButton>
        )}
      </div>
    </div>
  );
}

/* ─────────────────────────── The word ─────────────────────────── */

/** Big enough to read at arm's length, never "as large as fits": a short word must not carry across a room. */
const wordSize = () => Math.round(Math.min(88, Math.max(58, Math.min(window.innerWidth, window.innerHeight) * 0.185)));

function Word({ word }: { word: string }) {
  const [max, setMax] = useState(wordSize);
  useLayoutEffect(() => {
    const on = () => setMax(wordSize());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  // Labelled but never announced by itself: a screen reader would tell the team the answer.
  return (
    <div class="tl-word" role="group" aria-label={t('tlumach.turn.word', { word })} tabIndex={0}>
      <div class="tl-word__box" key={word} aria-hidden="true">
        <FitText text={word} max={max} min={26} />
      </div>
    </div>
  );
}

/** Seconds left, refreshed by the running clock; plays the last ticks and the end. */
function useClock(running: boolean, ticks: boolean): number {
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
      if (tick()) signalEnd();
      else read();
    }, 100);
    return () => clearInterval(id);
  }, [running]);
  return sec;
}

export function TurnView({ g, onMenu }: { g: Game; onMenu: () => void }) {
  const turn = g.turn!;
  const sec = useClock(!turn.hidden, true);
  const answer = (m: 'ok' | 'skip') => {
    const r = give(m);
    if (r === 'time') signalEnd();
    if (r !== 'done') return;
    blip(m === 'ok' ? 'yes' : 'no');
    haptic(m === 'ok' ? 14 : [14, 60, 14]);
  };
  if (turn.hidden) return <Covered onMenu={onMenu} sec={sec} />;
  return (
    <div class="tl-screen tl-turn">
      <div class="tl-band">
        <button type="button" class="tl-band__back" onClick={pauseTurn}>
          <PauseGlyph />
          <span>{t('tlumach.turn.pause')}</span>
        </button>
        <span class={sec <= TICKS ? 'tl-clock is-last' : 'tl-clock'} role="timer" aria-label={t('tlumach.turn.secondsLeft', { n: sec })}>
          {sec}
        </span>
        <span class="visually-hidden" aria-live="polite">
          {sec === 10 ? t('tlumach.turn.secondsLeft', { n: 10 }) : ''}
        </span>
      </div>
      <Word word={turn.cur} />
      <div class="tl-answers">
        <button type="button" class="tl-answer tl-answer--skip" onClick={() => answer('skip')}>
          <span>{t('tlumach.turn.skip')}</span>
          {g.cfg.penalty && <span class="tl-answer__minus">{t('tlumach.turn.minus')}</span>}
        </button>
        <button type="button" class="tl-answer tl-answer--ok" onClick={() => answer('ok')}>
          {t('tlumach.turn.ok')}
        </button>
      </div>
    </div>
  );
}

const PauseGlyph = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M8.5 5.5v13M15.5 5.5v13" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" />
  </svg>
);

function Covered({ sec, onMenu }: { sec: number; onMenu: () => void }) {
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
    primeAudio(true);
    if (resumeTurn()) haptic(18);
  };
  return (
    <div class="tl-screen tl-covered">
      <div class="tl-band">
        <span class="tl-band__meta" />
        <IconButton icon="more" label={t('tlumach.menu.open')} class="tl-band__end" onClick={onMenu} />
      </div>
      <div class="tl-covered__body">
        <h1 class="tl-big">{t('tlumach.turn.covered')}</h1>
        <p class="tl-note">{t('tlumach.turn.coveredLeft', { n: sec })}</p>
      </div>
      <div class="tl-dock">
        {state === 'failed' ? (
          <Button kind="primary" size="lg" block onClick={retryWords}>
            {t('tlumach.words.retry')}
          </Button>
        ) : (
          <GuardedButton armAt={state === 'ready' ? armAt : null} class="btn btn--primary btn--lg btn--block" onTap={go}>
            <span class="btn__label">{state === 'ready' ? t('tlumach.turn.resume') : t('tlumach.setup.loading')}</span>
          </GuardedButton>
        )}
      </div>
    </div>
  );
}

/* ─────────────────────────── The shared last word ─────────────────────────── */

export function LastWord({ g }: { g: Game }) {
  const [armAt] = useState(() => performance.now() + LAST_GUARD_MS);
  const turn = g.turn!;
  const sec = useClock(!turn.hidden, false);
  const own = teamNow(g);
  return (
    <div class="tl-screen tl-last">
      <div class="tl-band">
        <h1 class="tl-last__title">{turn.hidden ? t('tlumach.last.who') : t('tlumach.last.title')}</h1>
        {!turn.hidden && (
          <span class="tl-clock" role="timer" aria-label={t('tlumach.turn.secondsLeft', { n: sec })}>
            {sec}
          </span>
        )}
      </div>
      {turn.hidden ? <div class="tl-word" /> : <Word word={turn.cur} />}
      <div class="tl-takers">
        {lastTakers(g).map((i) => (
          <GuardedButton
            key={i}
            armAt={armAt}
            class={i === own ? 'tl-taker is-own' : 'tl-taker'}
            onTap={() => {
              if (giveLast(i)) blip('yes');
            }}
          >
            <span dir="auto">{g.teams[i]}</span>
          </GuardedButton>
        ))}
        <GuardedButton armAt={armAt} class="tl-taker tl-taker--none" onTap={() => giveLast(NOBODY)}>
          {t('tlumach.last.nobody')}
        </GuardedButton>
      </div>
    </div>
  );
}
