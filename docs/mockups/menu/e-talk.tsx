/** «Розмова»: the menu is one sentence about the evening; its words are the filters. */
import { useState } from 'preact/hooks';
import type { Game, Kind } from './games';
import { Beast } from './beasts';
import { Tools, paint, short, type Menu } from './kit';

const MANY = ['', '', 'двоє', 'троє', 'четверо', 'п’ятеро', 'шестеро', 'семеро', 'восьмеро', 'дев’ятеро', 'десятеро', 'одинадцятеро', 'дванадцятеро'];
const WHO: Array<[number, string]> = [[0, 'хтозна-скільки'], ...MANY.slice(2).map((w, k): [number, string] => [k + 2, w]), [16, 'понад дюжину']];
const WHAT: Array<[Kind | '', string]> = [['', 'пограти'], ['roles', 'пообманювати'], ['talk', 'посперечатися'], ['words', 'гратися словами'], ['draw', 'помалювати'], ['quiz', 'блиснути знаннями'], ['moves', 'порухатися'], ['cards', 'карт і кубиків']];
const TIME: Array<[number, string]> = [[0, 'досхочу'], [10, 'десять хвилин'], [20, 'хвилин двадцять'], [30, 'пів години'], [45, 'майже годину']];
type Slot = 'who' | 'what' | 'time';

/** The sentence, what it asks for, and the words to choose from. */
export function useSentence() {
  const [who, setWho] = useState(6);
  const [what, setWhat] = useState<Kind | ''>('');
  const [time, setTime] = useState(0);
  const [ask, setAsk] = useState<Slot | null>(null);
  const suits = (g: Game) => (!who || (g.players[0] <= who && who <= g.players[1])) && (!what || g.kind === what) && (!time || g.min <= time);
  // Not buttons: a phrase has to break between its words like the rest of the sentence.
  const word = (slot: Slot, text: string) => (
    <span
      role="button" tabIndex={0} class={ask === slot ? 'is-on' : ''} aria-expanded={ask === slot}
      onClick={() => setAsk(ask === slot ? null : slot)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setAsk(ask === slot ? null : slot); } }}
    >{text}</span>
  );
  const choose = <T,>(list: Array<[T, string]>, now: T, set: (v: T) => void) => list.map(([v, text]) => (
    <button type="button" key={text} class={v === now ? 'is-on' : ''} aria-pressed={v === now} onClick={() => { set(v); setAsk(null); }}>{text}</button>
  ));
  const J = '\u2060';
  const sentence = (
    <h4 class="say">
      Нас {word('who', WHO.find(([v]) => v === who)![1])}{J}, хочемо {word('what', WHAT.find(([v]) => v === what)![1])}{J}, часу {word('time', TIME.find(([v]) => v === time)![1])}{J}.
    </h4>
  );
  /** Over the games, not between them: nothing moves while one chooses. */
  const words = ask && (
    <>
      <button type="button" class="words__off" aria-label="Закрити" onClick={() => setAsk(null)} />
      <div class="words" key={ask}>
        {ask === 'who' && choose(WHO, who, setWho)}
        {ask === 'what' && choose(WHAT, what, setWhat)}
        {ask === 'time' && choose(TIME, time, setTime)}
      </div>
    </>
  );
  return { suits, sentence, words };
}

export function Talk({ games, open, find }: Menu) {
  const { suits, sentence, words } = useSentence();
  const yes = games.filter(suits);
  const no = games.filter((g) => !suits(g));
  return (
    <div class="talk-in"><div class="talk">
      <div class="top"><button type="button" class="k-room">До кімнати</button><Tools find={find} /></div>
      {sentence}
      <div class="talk__list">
        {yes.map((g) => (
          <button type="button" class="field" key={g.id} style={paint(g)} onClick={(e) => open(g, e.currentTarget)}>
            <span><b>{g.name}</b><small>{short(g)}</small></span>
            <Beast id={g.beast} at="xMaxYMax" />
          </button>
        ))}
        {!yes.length && <p class="talk__none">Такої гри ще немає. Ось решта:</p>}
        {no.map((g) => (
          <button type="button" class="field is-off" key={g.id} style={paint(g)} onClick={(e) => open(g, e.currentTarget)}>
            <span><b>{g.name}</b><small>{short(g)}</small></span>
          </button>
        ))}
      </div>
    </div>{words}</div>
  );
}
