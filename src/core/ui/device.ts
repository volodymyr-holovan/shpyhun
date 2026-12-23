import { useEffect, useRef } from 'preact/hooks';
import { settings } from '../state/settings';
import { nativeApi } from '../platform/platform';

/** Short vibration (Android browsers; iOS Safari ignores it silently). */
export function haptic(pattern: number | number[] = 12): void {
  if (!settings.value.haptics) return;
  const api = nativeApi();
  if (api) {
    api.vibrate(typeof pattern === 'number' ? [pattern] : pattern);
    return;
  }
  try {
    if ('vibrate' in navigator) navigator.vibrate(pattern);
  } catch {
    /* not supported */
  }
}

let audio: AudioContext | null = null;

/**
 * Unlock audio on a user gesture (iOS requires it before the timer can beep). iOS leaves the context
 * `interrupted` after a call or Siri, so anything that is not running is resumed. `loud` asks iOS to
 * play through the silent switch, for a game where the signal decides something.
 */
export function primeAudio(loud = false): void {
  if (!settings.value.sound) return;
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    if (loud) {
      const nav = navigator as Navigator & { audioSession?: { type: string } };
      if (nav.audioSession) nav.audioSession.type = 'playback';
    }
    audio ??= new Ctx();
    if (audio.state !== 'running') void audio.resume().catch(() => {});
  } catch {
    audio = null;
  }
}

/** One generated note, `at` seconds from now. */
function note(ctx: AudioContext, freq: number, at: number, dur: number, vol: number, type: OscillatorType = 'triangle', slideTo?: number): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const t = ctx.currentTime + 0.01 + at;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.03);
}

export type Blip = 'yes' | 'no' | 'tick' | 'pause' | 'end';

/** Short game sounds, told apart by ear: rising for yes, falling for no, a long loud signal for the end. */
export function blip(kind: Blip): void {
  if (!settings.value.sound) return;
  primeAudio();
  const ctx = audio;
  if (!ctx) return;
  switch (kind) {
    case 'yes':
      note(ctx, 620, 0, 0.09, 0.22);
      note(ctx, 930, 0.07, 0.14, 0.22);
      break;
    case 'no':
      note(ctx, 300, 0, 0.2, 0.26, 'triangle', 190);
      break;
    case 'tick':
      note(ctx, 1250, 0, 0.05, 0.14, 'square');
      break;
    case 'pause':
      note(ctx, 440, 0, 0.12, 0.18);
      break;
    case 'end':
      for (let i = 0; i < 3; i++) {
        note(ctx, 780, i * 0.24, 0.2, 0.42, 'sawtooth');
        note(ctx, 520, i * 0.24, 0.2, 0.34, 'square');
      }
      break;
  }
}

/**
 * Time is up: long and loud enough for a noisy table. Only now is an iPhone asked to play through its
 * silent switch, and it is given back at once, so the party's music does not stop for a whole round.
 */
export function endSignal(): void {
  haptic([350, 120, 350, 120, 700]);
  if (!settings.value.sound) return;
  primeAudio(true);
  const ctx = audio;
  if (!ctx) return;
  for (let i = 0; i < 5; i++) {
    const last = i === 4;
    note(ctx, 784, i * 0.34, last ? 0.9 : 0.24, 0.5, 'sawtooth');
    note(ctx, 523, i * 0.34, last ? 0.9 : 0.24, 0.4, 'square');
  }
  setTimeout(() => {
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession) nav.audioSession.type = 'auto';
  }, 2600);
}

const LAST_MINUTE_MS = 60_000;

/**
 * The sounds of a running clock: two ticks when the last minute begins, the long signal at zero.
 * A clock that is found already run out (the app came back, the screen was opened again) is silent:
 * nobody was there for that moment.
 */
export function useClockSounds(leftMs: number, running: boolean): void {
  const prev = useRef(leftMs);
  useEffect(() => {
    const before = prev.current;
    prev.current = leftMs;
    // A jump is not the clock ticking: a minute added, a return after a long absence.
    if (!running && leftMs > 0) return;
    if (before - leftMs > 5000 || leftMs >= before) return;
    if (document.visibilityState !== 'visible') return; // put away: the clock is about to be stopped (see AWAY_MS)
    if (before > LAST_MINUTE_MS && leftMs <= LAST_MINUTE_MS) {
      blip('tick');
      setTimeout(() => blip('tick'), 180);
      haptic(40);
    }
    if (before > 0 && leftMs <= 0) endSignal();
  }, [leftMs, running]);
}

/** Keep the screen on while `active` (Screen Wake Lock API, where available). */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !settings.value.keepAwake) return;
    const api = nativeApi();
    if (api) {
      api.setKeepAwake(true);
      return () => api.setKeepAwake(false);
    }
    const nav = navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<{ release(): Promise<void> }> } };
    if (!nav.wakeLock) return;
    let lock: { release(): Promise<void> } | null = null;
    let cancelled = false;
    const acquire = () => {
      if (document.visibilityState !== 'visible') return;
      nav.wakeLock!
        .request('screen')
        .then((l) => {
          if (cancelled) void l.release().catch(() => {});
          else lock = l;
        })
        .catch(() => {});
    };
    acquire();
    // The lock is dropped when the tab is hidden; take it again on return.
    document.addEventListener('visibilitychange', acquire);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', acquire);
      if (lock) void lock.release().catch(() => {});
    };
  }, [active]);
}
