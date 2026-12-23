import { useEffect } from 'preact/hooks';
import { settings } from '../../games/spy/state/store';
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

/** Three soft tones, generated (no audio files to download). */
export function chime(): void {
  if (!settings.value.sound) return;
  primeAudio();
  const ctx = audio;
  if (!ctx) return;
  const t0 = ctx.currentTime + 0.02;
  [660, 523, 784].forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    const t = t0 + i * 0.22;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.4);
  });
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
