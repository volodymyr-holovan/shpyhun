/**
 * The Ukrainian original, for somebody who does not read Ukrainian: how every word sounds and what it means
 * (review/dictionary.txt: `form|base form|kind|meanings`, both with their stress).
 */
import { unpack } from './phone';

export interface Word {
  /** As it stands in the text. */
  text: string;
  /** With the stressed vowel marked; the same letters otherwise. */
  form: string;
  base?: string;
  kind?: string;
  meanings?: string[];
}
const STRESS = /\u0301/g;
const bare = (s: string) => s.replace(STRESS, '').toLowerCase();

let book: Promise<Map<string, [string, string, string, string]>> | null = null;
const open = () =>
  (book ??= unpack('dictionary').then((raw) => {
    const out = new Map<string, [string, string, string, string]>();
    for (const line of raw.split(/\r?\n/)) {
      const [form, base, kind, meanings] = line.split('|');
      if (form && base && kind && meanings) out.set(bare(form), [form, base, kind, meanings]);
    }
    return out;
  }));

/** The words of a text in their order, each once. */
export async function wordsOf(text: string): Promise<Word[]> {
  const all = await open();
  const seen = new Set<string>();
  const out: Word[] = [];
  for (const w of text.replace(/\{\w+\}/g, ' ').match(/[\p{L}’'-]+/gu) ?? []) {
    const k = bare(w).replace(/'/g, '’');
    if (seen.has(k) || !/\p{L}/u.test(k)) continue;
    seen.add(k);
    const e = all.get(k);
    out.push(e ? { text: w, form: e[0], base: e[1], kind: e[2], meanings: e[3].split(/;\s*/) } : { text: w, form: w });
  }
  return out;
}

/** Ukrainian in German letters, as the Duden writes names, with the soft sh told from the hard one. */
const SOUNDS: Record<string, string> = {
  а: 'a', б: 'b', в: 'w', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'je', ж: 'sch', з: 's', и: 'y', і: 'i', ї: 'ji', й: 'j', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 'ss', т: 't', у: 'u', ф: 'f', х: 'ch', ц: 'z', ч: 'tsch', ш: 'sch', щ: 'schtsch', ь: '', ю: 'ju', я: 'ja', '’': '', "'": '',
};
/** In pieces: the stressed vowel apart. */
export function spoken(form: string): { text: string; loud: boolean }[] {
  const out: { text: string; loud: boolean }[] = [];
  const letters = [...form.normalize('NFD').replace(/и\u0306/g, 'й').replace(/і\u0308/g, 'ї').replace(/И\u0306/g, 'Й').replace(/І\u0308/g, 'Ї')];
  letters.forEach((c, i) => {
    if (c === '\u0301') return;
    const low = c.toLowerCase();
    let s = SOUNDS[low] ?? c;
    if (low !== c && s) s = s[0]!.toUpperCase() + s.slice(1);
    const loud = letters[i + 1] === '\u0301';
    const last = out.at(-1);
    if (last && last.loud === loud && !loud) last.text += s;
    else out.push({ text: s, loud });
  });
  return out;
}

/** A Ukrainian voice of this computer, if it has one. */
export function speak(text: string): boolean {
  const voice = window.speechSynthesis?.getVoices().find((v) => v.lang.startsWith('uk'));
  if (!voice) return false;
  const u = new SpeechSynthesisUtterance(text.replace(STRESS, '').replace(/\{\w+\}/g, ''));
  u.voice = voice;
  u.lang = voice.lang;
  u.rate = 0.85;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
  return true;
}
export const canSpeak = (): boolean => !!window.speechSynthesis?.getVoices().some((v) => v.lang.startsWith('uk'));
