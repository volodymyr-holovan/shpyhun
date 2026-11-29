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

/** Unlock audio on a user gesture (iOS requires it before the timer can beep). */
export function primeAudio(): void {
  if (!settings.value.sound) return;
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    audio ??= new Ctx();
    if (audio.state === 'suspended') void audio.resume();
  } catch {
    audio = null;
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
