/** The phone beside the table: where a text stands, and the game itself. */
import { render } from 'preact';
import { signal, type Signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { call, crew, dismiss, help, me, mine, pause, room, setHelp, type Help, type Member } from './crew';
import { GAMES, type Item } from './items';
import { draw, NOTICE, screensOf, trouble } from './places';
import { entries, place } from './state';

export const tab = signal<'place' | 'play'>('place');
/** Whose place is shown. */
export const target = signal<Item | null>(null);
const picking = signal(false);

const SIZES = [
  ['320 × 568', 320, 568],
  ['360 × 640', 360, 640],
  ['390 × 844', 390, 844],
  ['430 × 932', 430, 932],
  ['Quer 844 × 390', 844, 390],
  ['Tablet 768 × 1024', 768, 1024],
] as const;
const size = signal(2);

export function show(t: 'place' | 'play'): void {
  tab.value = t;
  picking.value = false;
  if (t === 'play')
    void mine.start().then((h) => {
      const game = place.peek().area;
      if (h.screen() === 'menu' && (GAMES as readonly string[]).includes(game)) h.open(`${game}/home`);
    });
}

const NOWHERE: Record<Item['kind'], string> = {
  message: 'Dieser Text ist selten zu sehen, darum fehlt sein Bildschirm hier. Die Zeile daneben reicht, um ihn zu prüfen.',
  content: 'Für dieses Wort gibt es hier keinen Bildschirm. Im Spiel kommt es trotzdem vor.',
  search: 'Das steht auf keinem Bildschirm: Es hilft nur der Suche im Menü.',
  stock: 'Dieser Text kommt noch in keinem Spiel vor.',
};

/** The ring around the text that is meant. */
function ring(doc: Document, r: DOMRect): void {
  doc.getElementById('here')?.remove();
  if (!r.width) return;
  const el = doc.createElement('div');
  el.id = 'here';
  Object.assign(el.style, { position: 'fixed', left: `${r.left - 7}px`, top: `${r.top - 5}px`, width: `${r.width + 14}px`, height: `${r.height + 10}px`, borderRadius: '11px 9px 12px 8px', zIndex: '2147483647', pointerEvents: 'none', border: '3px solid #fbf5e6', boxShadow: '0 0 0 3px #17120a' });
  doc.body.append(el);
  el.animate([{ boxShadow: '0 0 0 3px #17120a, 0 0 0 2000px rgba(10,8,4,0.62)' }, { boxShadow: '0 0 0 3px #17120a, 0 0 0 2000px rgba(10,8,4,0.62)', offset: 0.6 }, { boxShadow: '0 0 0 3px #17120a, 0 0 0 2000px rgba(10,8,4,0)' }], { duration: 1500, easing: 'ease-out' });
}

function Place({ shown, onState }: { shown: boolean; onState: (s: { n: number; at: number; step: (d: number) => void; say: string | null; bad: string | null }) => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [list, setList] = useState<{ screen: number; slot: string }[]>([]);
  const [at, setAt] = useState(0);
  const item = target.value;
  const rung = useRef('');
  useEffect(() => {
    let on = true;
    setAt(0);
    if (item) void screensOf(item).then((l) => on && setList(l));
    else setList([]);
    return () => void (on = false);
  }, [item]);
  const step = (d: number) => setAt((n) => (n + d + list.length) % Math.max(1, list.length));
  const here = list[Math.min(at, list.length - 1)];
  const text = entries.value;
  useEffect(() => {
    if (!item) return onState({ n: 0, at: 0, step, say: 'Klick rechts auf einen Text. Hier siehst du dann, wo er vorkommt.', bad: null });
    if (!ready || !shown) return;
    if (!here) {
      if (frame.current?.contentDocument) frame.current.contentDocument.body.innerHTML = '';
      return onState({ n: 0, at: 0, step, say: NOWHERE[item.kind], bad: null });
    }
    let on = true;
    void draw(frame.current!, here.screen, { slot: here.slot, item }).then(({ found, aloud }) => {
      if (!on || !frame.current?.contentDocument) return;
      const doc = frame.current.contentDocument;
      const id = `${item.id} ${here.screen} ${size.value}`;
      if (found) ring(doc, found.getBoundingClientRect());
      if (rung.current === id) doc.getElementById('here')?.getAnimations().forEach((a) => a.finish());
      rung.current = id;
      onState({ n: list.length, at: Math.min(at, list.length - 1), step, say: here.slot === NOTICE ? 'Sein eigener Bildschirm ist selten und fehlt hier. Deshalb steht der Text als Hinweis auf einem anderen.' : aloud ? 'Steht nicht auf dem Bildschirm: Das Handy liest es blinden Menschen vor.' : null, bad: aloud ? null : trouble(doc, found) });
    });
    return () => void (on = false);
  }, [item, here?.screen, here?.slot, text, ready, shown, size.value, list]);
  return <iframe ref={frame} class="phone__frame phone__frame--place" title="Fundstelle" tabIndex={-1} hidden={!shown || !here} srcdoc="<!doctype html><html lang='de'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width'></head><body></body></html>" onLoad={() => setReady(true)} />;
}

const STATES = { comes: 'kommt gerade', plays: 'spielt', waits: 'wartet', paused: 'macht Pause', outside: 'kam nicht rein' } as const;

/** Over every bot's phone. */
function BotBar({ m }: { m: Member }) {
  return (
    <>
      <span class="bot__who">{m.name}</span>
      <span class="bot__state">{STATES[m.state.value!]}</span>
      <button type="button" class="quiet" onClick={() => pause(m)}>
        {m.state.value === 'paused' ? 'Weiter' : 'Pause'}
      </button>
      <button type="button" class="quiet" onClick={() => dismiss(m)}>
        Raus
      </button>
    </>
  );
}

function Bots({ watching }: { watching: Signal<boolean> }) {
  const r = room.value;
  useEffect(() => crew.value.forEach((m) => render(<BotBar m={m} />, m.phone.frame.closest('.bot')!.querySelector('.bot__name')!)), [crew.value]);
  if (r)
    return (
      <div class="bots-box">
        <div class="bots-box__line">
          <button type="button" class="act" onClick={call} disabled={!r.code || crew.value.length >= 11}>
            Bot dazuholen
          </button>
          {crew.value.length > 0 && (
            <button type="button" class="quiet" onClick={() => (watching.value = !watching.value)}>
              {watching.value ? 'Zurück zu den Texten' : 'Bots zusehen'}
            </button>
          )}
        </div>
        {crew.value.length === 0 && <p>{`Der Raum ${r.code ?? ''} ist offen. Hol Bots dazu oder gib den Code Freunden, die diese Seite auch haben.`}</p>}
        {crew.value.length > 0 && <p>{`Im Raum: ${crew.value.map((m) => m.name + (m.state.value === 'comes' ? ' (kommt gerade)' : m.state.value === 'outside' ? ' (kam nicht rein)' : '')).join(', ')}`}</p>}
        <label class="tick-line">
          <input type="checkbox" checked={help.value === 'all'} onChange={(e) => setHelp(e.currentTarget.checked ? 'all' : 'off')} />
          Ein Bot spielt auch für mich
        </label>
      </div>
    );
  const choice = (id: Help, name: string) => (
    <button type="button" role="radio" aria-checked={help.value === id} onClick={() => setHelp(id)}>
      {name}
    </button>
  );
  return (
    <div class="bots-box">
      <div class="shows" role="radiogroup" aria-label="Bots auf diesem Handy">
        {choice('off', 'Ohne Bots')}
        {choice('others', 'Bots für die anderen')}
        {choice('all', 'Bots für alle')}
      </div>
      {help.value === 'others' && (
        <label class="me">
          Du bist
          <input value={me.value} onInput={(e) => (me.value = e.currentTarget.value.trim())} />
        </label>
      )}
      {help.value === 'off' && <p>Öffnest du im Spiel einen Raum, kannst du hier Bots hineinholen.</p>}
    </div>
  );
}

export function Stage({ onPick, onFound, watching }: { onPick: (x: number, y: number) => Item[]; onFound: (i: Item) => void; watching: Signal<boolean> }) {
  const box = useRef<HTMLDivElement>(null);
  const phone = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [info, setInfo] = useState<{ n: number; at: number; step: (d: number) => void; say: string | null; bad: string | null }>({ n: 0, at: 0, step: () => {}, say: null, bad: null });
  const [missed, setMissed] = useState(false);
  const [, w, h] = SIZES[size.value]!;
  const playing = tab.value === 'play';
  useEffect(() => phone.current!.append(mine.frame), []);
  useLayoutEffect(() => {
    const el = box.current!;
    const fit = () => setScale(Math.min(1, el.clientWidth / w, el.clientHeight / h));
    const see = new ResizeObserver(fit);
    see.observe(el);
    fit();
    return () => see.disconnect();
  }, [w, h]);
  // «Text wählen»: one tap on the running game is a question, not a move.
  useEffect(() => {
    if (!picking.value || !playing) return;
    const cover = document.createElement('div');
    cover.className = 'phone__pick';
    phone.current!.append(cover);
    cover.addEventListener('click', (e) => {
      const r = cover.getBoundingClientRect();
      const found = onPick(((e.clientX - r.left) * w) / r.width, ((e.clientY - r.top) * h) / r.height);
      picking.value = false;
      setMissed(!found.length);
      if (found[0]) onFound(found[0]);
    });
    return () => cover.remove();
  }, [picking.value, playing, w, h]);
  return (
    <aside class="stage" aria-label="Handy">
      <div class="stage__top">
        <div class="shows" role="radiogroup" aria-label="Handy zeigt">
          <button type="button" role="radio" aria-checked={!playing} onClick={() => show('place')}>
            Fundstelle
          </button>
          <button type="button" role="radio" aria-checked={playing} onClick={() => (setMissed(false), show('play'))}>
            Spielen
          </button>
        </div>
        <select aria-label="Handygröße" value={size.value} onChange={(e) => (size.value = Number(e.currentTarget.value))}>
          {SIZES.map(([name], i) => (
            <option value={i}>{name}</option>
          ))}
        </select>
      </div>
      <div class="stage__box" ref={box}>
        <div class="phone__place" style={{ width: `${w * scale}px`, height: `${h * scale}px` }}>
          <div class={playing ? 'phone is-playing' : 'phone'} ref={phone} style={{ width: `${w}px`, height: `${h}px`, transform: `scale(${scale})` }}>
            <Place shown={!playing} onState={setInfo} />
          </div>
          {!playing && !info.n && info.say && <p class="phone__say">{info.say}</p>}
        </div>
      </div>
      <div class="stage__foot">
        {!playing && (
          <>
            {info.n > 1 && (
              <div class="pager">
                <button type="button" class="quiet" onClick={() => info.step(-1)}>
                  Zurück
                </button>
                <span>{`Stelle ${info.at + 1} von ${info.n}`}</span>
                <button type="button" class="quiet" onClick={() => info.step(1)}>
                  Weiter
                </button>
              </div>
            )}
            {info.n > 0 && info.say && <p>{info.say}</p>}
            {info.bad && <p class="bad">{info.bad}</p>}
          </>
        )}
        {playing && (
          <>
            <div class="stage__tools">
              <button type="button" class="quiet" aria-pressed={picking.value} onClick={() => ((picking.value = !picking.value), setMissed(false))}>
                Text wählen
              </button>
              <button type="button" class="quiet" onClick={() => mine.hook?.back()}>
                Zurück
              </button>
              <button type="button" class="quiet" title="Stellt die Uhr des Spiels vor" onClick={() => (mine.ahead.ms += 30_000)} disabled={!!room.value}>
                Uhr + 30 s
              </button>
              <button type="button" class="quiet" onClick={() => mine.hook?.menu()}>
                Menü
              </button>
              <button type="button" class="quiet" onClick={() => void mine.restart(true)}>
                Alles vergessen
              </button>
            </div>
            {picking.value && <p>Tippe im Spiel auf den Text, um den es geht.</p>}
            {missed && <p class="bad">Zu dieser Stelle gibt es keinen Text in der Liste.</p>}
            <Bots watching={watching} />
          </>
        )}
      </div>
    </aside>
  );
}
