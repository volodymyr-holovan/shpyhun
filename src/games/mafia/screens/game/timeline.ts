/**
 * The narrated night: wake, window, sleep, step after step. It belongs to the night itself and not to
 * what is on screen, so covering the host's screen never touches it. A pause ends the step on the air;
 * the night then goes on from «усі заплющують очі» and that step's first line.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { script, type MafiaGame } from '../../logic/engine';
import { jitter, planStep, type StepPlan } from '../../logic/night';
import { dawn } from '../../logic/story';
import { commit, game, setGame } from '../../state/store';
import { say, setVoiceEnabled, stopVoice, unlockVoice, wait, type VoiceId } from '../../voice';

export interface Timeline {
  mode: 'ready' | 'running' | 'paused';
  /** The woken role may choose now. */
  open: boolean;
  /** The line being said. */
  line: VoiceId | null;
  /** Seconds left in the window. */
  left: number;
  /** Counts starts and resumes: a window that opened again is a new one. */
  run: number;
  /** From a tap: it also lets the narrator speak. */
  start: () => void;
  pause: () => void;
}

/** What the back guard needs to know (Game.tsx): pauses a running night and says that it did. */
export const nightOnAir: { pause: (() => void) | null } = { pause: null };

export function currentStep(g: MafiaGame): StepPlan | null {
  const step = script(g)[g.step];
  return step ? planStep(g, step) : null;
}

export function useTimeline(g: MafiaGame, active: boolean): Timeline {
  // Reopened in the middle of a night: everybody closes their eyes first.
  const [mode, setMode] = useState<Timeline['mode']>(g.step > 0 ? 'paused' : 'ready');
  const [run, setRun] = useState(0);
  const [open, setOpen] = useState(false);
  const [line, setLine] = useState<VoiceId | null>(null);
  const [left, setLeft] = useState(0);
  const lead = useRef<readonly VoiceId[]>([]);

  const pause = () => {
    setOpen(false);
    setLine(null);
    setMode('paused');
    stopVoice();
  };
  const start = () => {
    unlockVoice();
    lead.current = mode === 'paused' ? ['night_closeEyes'] : [g.night === 0 ? 'night_first_start' : 'night_start', 'night_closeEyes'];
    setRun((n) => n + 1);
    setMode('running');
  };

  const running = active && mode === 'running';
  useEffect(() => {
    if (!running) return;
    nightOnAir.pause = pause;
    return () => {
      nightOnAir.pause = null;
    };
  }, [running]);

  useEffect(() => {
    if (!running) return;
    const plan = currentStep(g);
    const ac = new AbortController();
    const sig = ac.signal;
    const speak = async (ids: readonly VoiceId[]) => {
      for (const id of ids) {
        if (sig.aborted) return;
        setLine(id);
        await say(id, sig);
        await wait(250, sig);
      }
    };
    void (async () => {
      setVoiceEnabled(g.voice);
      const intro = lead.current;
      lead.current = [];
      if (intro.length) {
        await speak(intro);
        await wait(1500, sig);
      }
      if (sig.aborted) return;
      if (!plan) {
        await speak(['day_start']);
        const cur = game.value;
        if (!sig.aborted && cur) commit(dawn(cur));
        return;
      }
      await speak(plan.before);
      if (sig.aborted) return;
      const end = performance.now() + plan.windowMs + jitter();
      setLine(null);
      setOpen(true);
      while (!sig.aborted && performance.now() < end) {
        setLeft(Math.ceil((end - performance.now()) / 1000));
        await wait(Math.min(250, end - performance.now()), sig);
      }
      if (sig.aborted) return;
      setOpen(false);
      await speak(plan.after);
      await wait(1200, sig);
      const cur = game.value;
      if (!sig.aborted && cur?.phase === 'night') setGame({ ...cur, step: cur.step + 1 });
    })();
    return () => ac.abort();
  }, [running, run, g.step]);

  return { mode, open: running && open, line, left, run, start, pause };
}
