/**
 * The narrator. Lines are recorded files (assets/voice/<lang>/<id>.m4a, made with VoiceStudio; see
 * docs/research/mafia-voice.md). `say` resolves when the line has finished. When the voice is off,
 * a file is missing (a language without recordings) or playback fails, it waits for the line's estimated length instead, so the
 * night's timing is the same either way and never blocks on audio.
 *
 * One audio element plays every line: iOS lets an element play only after a tap has started it,
 * so `unlockVoice()` (called from the taps that begin a night or a game) starts it with a short
 * silent clip, and later lines reuse it by swapping `src`.
 */
import { locale, t, type TextKey } from '../../core/i18n';
import { GERMAN } from '../../i18n/languages';
import silence from './assets/silence.m4a?url';

const files = import.meta.glob<string>('./assets/voice/*/*.m4a', { eager: true, query: '?url', import: 'default' });

export type VoiceId = keyof typeof import('./i18n/uk/voice').voice;

let enabled = true;
let el: HTMLAudioElement | null = null;
/** Bumped on every new line or stop: events of an older line are ignored. */
let token = 0;

function element(): HTMLAudioElement | null {
  if (el) return el;
  try {
    el = new Audio();
    el.preload = 'auto';
  } catch {
    el = null;
  }
  return el;
}

export function setVoiceEnabled(on: boolean): void {
  enabled = on;
  if (!on) stopVoice();
}

/** The line as text (shown on screen while it plays). */
export function lineText(id: VoiceId): string {
  return t(`mafia.voice.${id}` as TextKey);
}

/** Roughly how long a line takes to say: used when there is no sound. */
export function estimateMs(id: VoiceId): number {
  return Math.min(9000, 700 + lineText(id).length * 62);
}

/** Call from a tap. Also asks iOS to play through the silent switch where the browser supports it. */
export function unlockVoice(): void {
  try {
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession) nav.audioSession.type = 'playback';
  } catch {
    /* not supported */
  }
  const a = element();
  if (!a) return;
  token++;
  try {
    a.src = silence;
    void a.play().catch(() => {});
  } catch {
    /* no audio */
  }
}

export function stopVoice(): void {
  token++;
  el?.pause();
  if (GERMAN) window.speechSynthesis?.cancel();
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const tm = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(tm);
      resolve();
    });
  });
}

/**
 * German has no recordings yet: on the page of its reviewer (docs/concepts/24-german.md) the browser's own voice
 * stands in for them, if it has one that speaks German.
 */
function aloud(id: VoiceId, signal?: AbortSignal): Promise<void> {
  const speech = window.speechSynthesis as SpeechSynthesis | undefined;
  const voice = speech?.getVoices().find((v) => v.lang.startsWith('de') && v.localService) ?? speech?.getVoices().find((v) => v.lang.startsWith('de'));
  if (!speech || !voice) return wait(estimateMs(id), signal);
  return new Promise((resolve) => {
    const line = new SpeechSynthesisUtterance(lineText(id));
    line.voice = voice;
    line.lang = voice.lang;
    line.onend = line.onerror = () => resolve();
    signal?.addEventListener('abort', () => (speech.cancel(), resolve()));
    setTimeout(resolve, estimateMs(id) + 6000);
    speech.speak(line);
  });
}

/** Speak one line; resolves when it ends (or after its estimated length without sound). */
export async function say(id: VoiceId, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return;
  const url = files[`./assets/voice/${locale.peek()}/${id}.m4a`];
  const a = element();
  if (GERMAN && enabled && !url) return aloud(id, signal);
  if (!enabled || !url || !a) return wait(estimateMs(id), signal);
  const mine = ++token;
  a.pause();
  a.src = url;
  const done = new Promise<void>((resolve) => {
    let over = false;
    const finish = () => {
      if (over) return;
      over = true;
      a.removeEventListener('ended', onEnd);
      a.removeEventListener('error', onError);
      resolve();
    };
    const onEnd = () => finish();
    // A broken file still takes the line's time; a line cut by the next one ends at once.
    const onError = () => (mine === token ? void wait(estimateMs(id)).then(finish) : finish());
    a.addEventListener('ended', onEnd);
    a.addEventListener('error', onError);
    signal?.addEventListener('abort', () => {
      if (mine === token) a.pause();
      finish();
    });
    // A stuck element must not hold the night: give up a little after the expected length.
    setTimeout(finish, estimateMs(id) + 6000);
  });
  try {
    await a.play();
  } catch {
    return wait(estimateMs(id), signal);
  }
  await done;
}

/** Speak several lines in a row. */
export async function sayAll(ids: readonly VoiceId[], signal?: AbortSignal): Promise<void> {
  for (const id of ids) {
    if (signal?.aborted) return;
    await say(id, signal);
    await wait(250, signal);
  }
}

let tail: Promise<void> = Promise.resolve();

/** Lines from different screens wait their turn instead of cutting each other (the day screens). */
export function queue(ids: readonly VoiceId[], signal?: AbortSignal): Promise<void> {
  tail = tail.then(() => sayAll(ids, signal));
  return tail;
}

export { wait };
