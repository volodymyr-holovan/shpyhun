/** The page itself (docs/concepts/24-german.md): areas, the table of texts, and the phone. */
import { render } from 'preact';
import { computed, effect, signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Plural } from '../src/core/i18n';
import { areas, byId, GAMES, type Area, type Item, type Text } from './items';
import { approveAll, begin, bring, change, download, downloadAll, entries, faults, folder, keptHere, later, PAGE_FILE, pickFolder, place, progress, same, savedAt, saveFiles, textOf, useFolder, wakeFolder, write } from './state';
import { canSpeak, speak, spoken, wordsOf, type Word } from './dictionary';
import { Stage, show, tab, target } from './stage';
import { call, crew, itemsAt, mine, quarters, room, setHelp, started } from './crew';
import { explore, listen, snap } from './record';
import { net } from './hub';
import './page.css';

export const selected = signal<string | null>(null);
const query = signal('');
const watching = signal(false);

const SHOWS = [
  ['alle', 'Alle'],
  ['offen', 'Offen'],
  ['geändert', 'Geändert'],
  ['freigegeben', 'Freigegeben'],
  ['anmerkung', 'Anmerkungen'],
] as const;

/** A single word of a long list needs no row of its own. */
const isWord = (i: Item) => i.kind === 'content' && i.uk === undefined && !i.alt.length && !/[|=]/.test(i.de as string) && (i.de as string).length < 26;
const plain = (t: Text | undefined): string => (t === undefined ? '' : typeof t === 'string' ? t : [...new Set(Object.values(t) as string[])].join(' / '));

const areaNow = computed<Area | undefined>(() => areas.find((a) => a.id === place.value.area));
const rows = computed<Item[]>(() => {
  const q = query.value.trim().toLowerCase();
  const all = entries.value;
  const base = q ? [...(areaNow.value?.items ?? []), ...areas.filter((a) => a !== areaNow.value).flatMap((a) => a.items)].filter((i) => `${plain(i.uk)}\n${plain(i.de)}\n${plain(all.get(i.id)?.text)}`.toLowerCase().includes(q)) : (areaNow.value?.items ?? []).filter((i) => !place.value.group || i.group === place.value.group);
  switch (place.value.show) {
    case 'offen':
      // The one being worked on stays where it is.
      return base.filter((i) => !all.get(i.id)?.ok || i.id === selected.value);
    case 'geändert':
      return base.filter((i) => all.get(i.id)?.text !== undefined);
    case 'freigegeben':
      return base.filter((i) => all.get(i.id)?.ok);
    case 'anmerkung':
      return base.filter((i) => all.get(i.id)?.note);
    default:
      return base;
  }
});
const PAGE = 60;
const WORDS = 180;
const size = computed(() => (rows.value.length && rows.value.every(isWord) ? WORDS : PAGE));
const pages = computed(() => Math.max(1, Math.ceil(rows.value.length / size.value)));
const pageNow = computed(() => Math.min(place.value.page, pages.value - 1));

function go(next: Partial<typeof place.value>): void {
  place.value = { ...place.value, page: 0, ...next };
  later();
}
function select(i: Item | null): void {
  selected.value = i?.id ?? null;
  if (i) {
    target.value = i;
    if (!watching.value) show('place');
  }
}
/** Open the row of an item wherever it is. */
export function reveal(i: Item): void {
  query.value = '';
  const a = areas.find((x) => x.id === i.area)!;
  const inGroup = a.items.filter((x) => x.group === i.group);
  const per = inGroup.every(isWord) ? WORDS : PAGE;
  place.value = { area: i.area, group: i.group, show: 'alle', page: Math.floor(inGroup.indexOf(i) / per) };
  watching.value = false;
  selected.value = i.id;
  target.value = i;
  later();
  requestAnimationFrame(() => document.getElementById(`row-${i.id}`)?.scrollIntoView({ block: 'center' }));
}

/* ─────────────────────────── Small things ─────────────────────────── */

const Tick = () => (
  <svg class="tick" viewBox="0 0 20 20" aria-hidden="true">
    <path d="M2.6 11.2 5 8.9l3.2 3.3L15.3 4l2.4 2L8.4 16.8z" fill="currentColor" />
  </svg>
);

/** A field as high as what is in it. */
function Field({ value, onInput, label, area, placeholder, id, focus, onKeyDown }: { value: string; onInput: (v: string) => void; label: string; area?: boolean; placeholder?: string; id?: string; focus?: boolean; onKeyDown?: (e: KeyboardEvent) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.style.height = '0';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  useEffect(() => {
    if (focus) ref.current!.focus({ preventScroll: true });
  }, [focus]);
  return <textarea ref={ref} id={id} class={area ? 'field field--note' : 'field'} rows={1} aria-label={label} placeholder={placeholder} value={value} onInput={(e) => onInput(e.currentTarget.value)} onKeyDown={onKeyDown} spellcheck lang="de" />;
}

/** What the game puts into a text, in words. */
const SLOTS: Record<string, string> = {
  n: 'Zahl', name: 'Name', value: 'Angabe', total: 'Gesamtzahl', names: 'Namen', min: 'Minimum', max: 'Maximum', code: 'Raumcode', count: 'Anzahl', who: 'Wer', word: 'Wort', list: 'Liste', a: 'Teil 1', b: 'Teil 2', game: 'Spiel', text: 'Text', modules: 'Sets', version: 'Version', current: 'Nummer', players: 'Spieler', locations: 'Orte', line: 'Zeile', index: 'Nummer', time: 'Zeit', years: 'Jahre', size: 'Größe', ready: 'bereit', label: 'Name', theme: 'Thema', res: 'Ergebnis', location: 'Ort', lines: 'Striche', words: 'Wörter', won: 'gewonnen', unit: 'Einheit', stage: 'Etappe', stages: 'Etappen', seat: 'Platz', room: 'Raum', reason: 'Grund', places: 'Plätze', open: 'offen', i: 'Nummer', card: 'Karte', active: 'aktiv', why: 'Grund', votes: 'Stimmen', voted: 'abgestimmt', title: 'Titel', sex: 'Geschlecht', seen: 'gesehen', red: 'Rot', blue: 'Blau', profession: 'Beruf', points: 'Punkte', plus: 'Plus', percent: 'Prozent', perModule: 'pro Set', people: 'Personen', noun: 'Wort', need: 'nötig', meta: 'Angaben', matchPrefix: 'Fundstelle', matchMore: 'weitere', mark: 'Zeichen', mafia: 'Mafia', lost: 'verloren', level: 'Stufe', left: 'übrig', have: 'vorhanden', done: 'fertig', detail: 'Detail', copied: 'kopiert', cat: 'Kategorie', cats: 'Kategorien', age: 'Alter',
};
const slotName = (p: string) => SLOTS[p.slice(1, -1)] ?? p.slice(1, -1);

/** The text with its placeholders told apart. */
const Shown = ({ text }: { text: string }) => (
  <>
    {text.split(/(\{\w+\})/).map((p) => (/^\{\w+\}$/.test(p) ? <span class="slot">{slotName(p)}</span> : p))}
  </>
);
const Both = ({ text }: { text: Text }) =>
  typeof text === 'string' ? (
    <Shown text={text} />
  ) : (
    <>
      <span class="form">
        <Shown text={text.one} />
      </span>
      <span class="form">
        <Shown text={text.other} />
      </span>
    </>
  );

/* ─────────────────────────── The original ─────────────────────────── */

function Meaning({ text }: { text: string }) {
  const [words, setWords] = useState<Word[] | null>(null);
  useEffect(() => {
    let on = true;
    void wordsOf(text).then((w) => on && setWords(w));
    return () => void (on = false);
  }, [text]);
  if (!words) return null;
  return (
    <div class="meaning">
      {canSpeak() && (
        <button type="button" class="quiet" onClick={() => speak(text)}>
          Vorlesen
        </button>
      )}
      <dl>
        {words.map((w) => (
          <div class="word" key={w.text}>
            <dt>
              <span lang="uk">{w.form.normalize('NFC')}</span>
              <span class="said">
                {spoken(w.form).map((p) => (p.loud ? <b>{p.text}</b> : p.text))}
              </span>
            </dt>
            <dd>
              {w.meanings ? w.meanings.join(', ') : 'nicht im Wörterbuch dieser Seite'}
              {w.kind && (
                <span class="kind">
                  {w.kind}
                  {w.base && w.base.replace(/\u0301/g, '') !== w.form.replace(/\u0301/g, '').toLowerCase() && (
                    <>
                      , zu <span lang="uk">{w.base.normalize('NFC')}</span>
                    </>
                  )}
                </span>
              )}
              {!w.meanings && (
                <a class="kind" href={`https://de.wiktionary.org/w/index.php?search=${encodeURIComponent(w.text.toLowerCase())}`} target="_blank" rel="noreferrer">
                  bei Wiktionary suchen
                </a>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/* ─────────────────────────── A row ─────────────────────────── */

function approve(i: Item, next = false): void {
  const e = entries.peek().get(i.id);
  if (faults(i, textOf(i)).length) return;
  change(i, { ok: e?.ok && !next ? undefined : true });
  if (next) {
    const list = rows.peek();
    const after = list.slice(list.indexOf(i) + 1).find((x) => !entries.peek().get(x.id)?.ok);
    select(after ?? null);
    if (after) requestAnimationFrame(() => document.getElementById(`row-${after.id}`)?.scrollIntoView({ block: 'nearest' }));
  }
}

function Pass({ i }: { i: Item }) {
  const e = entries.value.get(i.id);
  const bad = faults(i, textOf(i)).length > 0;
  return (
    <button type="button" class={e?.ok ? 'pass pass--done' : 'pass'} disabled={bad} aria-pressed={!!e?.ok} onClick={(ev) => (ev.stopPropagation(), approve(i))}>
      {e?.ok && <Tick />}
      {e?.ok ? 'Freigegeben' : 'Passt'}
    </button>
  );
}

function Editor({ i, note }: { i: Item; note: boolean }) {
  const e = entries.value.get(i.id);
  const now = textOf(i);
  const bad = faults(i, now);
  const keys = (ev: KeyboardEvent) => {
    if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) {
      ev.preventDefault();
      approve(i, true);
    }
  };
  const choices: { text: Text; name: string }[] = [{ text: i.de, name: 'Vorschlag' }, ...i.alt.map((text) => ({ text, name: 'Variante' }))];
  const slots = [...new Set(plain(i.de).match(/\{\w+\}/g) ?? [])];
  return (
    <div class="editor" onClick={(ev) => ev.stopPropagation()}>
      {i.alt.length > 0 && (
        <div class="choices" role="radiogroup" aria-label="Varianten">
          {choices.map((c) => (
            <button type="button" role="radio" aria-checked={same(c.text, now)} class="choice" onClick={() => write(i, c.text)}>
              <span class="choice__text">
                <Both text={c.text} />
              </span>
              <span class="choice__name">{c.name}</span>
            </button>
          ))}
        </div>
      )}
      {i.why && <p class="why">{i.why}</p>}
      {typeof now === 'string' ? (
        <Field label="Dein Text" value={now} onInput={(v) => write(i, v)} onKeyDown={keys} focus={!note} />
      ) : (
        <div class="two">
          <label>
            <span>Bei 1</span>
            <Field label="Bei 1" value={now.one} onInput={(v) => write(i, { ...(now as Plural), one: v })} onKeyDown={keys} focus={!note} />
          </label>
          <label>
            <span>Bei allen anderen</span>
            <Field label="Bei allen anderen Zahlen" value={now.other} onInput={(v) => write(i, { ...(now as Plural), other: v })} onKeyDown={keys} />
          </label>
        </div>
      )}
      {bad.map((b) => (
        <p class="bad" role="alert">
          {b}
        </p>
      ))}
      {slots.length > 0 && !bad.length && <p class="hint">{`${slots.map((s) => `${s} ist: ${slotName(s)}`).join(', ')}. Das setzt das Spiel ein; verschieben darfst du es.`}</p>}
      <Field area label="Anmerkung" placeholder="Anmerkung: verrutscht, passt nicht rein, sagt keiner so …" value={e?.note ?? ''} onInput={(v) => change(i, { note: v })} focus={note} />
      {!same(now, i.de) && (
        <button type="button" class="quiet" onClick={() => write(i, i.de)}>
          Vorschlag wiederherstellen
        </button>
      )}
    </div>
  );
}

function Row({ i, where }: { i: Item; where: boolean }) {
  const [meaning, setMeaning] = useState(false);
  const [note, setNote] = useState(false);
  const open = selected.value === i.id;
  const e = entries.value.get(i.id);
  const now = textOf(i);
  return (
    <li id={`row-${i.id}`} class={['row', open && 'is-open', e?.ok && 'is-done'].filter(Boolean).join(' ')} onClick={() => !open && (setNote(false), select(i))}>
      {where && <p class="row__where">{`${areas.find((a) => a.id === i.area)!.name}, ${i.group}`}</p>}
      <div class="row__uk">
        {i.uk === undefined ? (
          <span class="fresh">ohne Original</span>
        ) : (
          <button type="button" class="original" lang="uk" aria-expanded={meaning} title="Aussprache und Bedeutung" onClick={(ev) => (ev.stopPropagation(), setMeaning(!meaning))}>
            <Both text={typeof i.uk === 'string' ? i.uk : ({ one: i.uk.one, other: i.uk.many ?? i.uk.other } as Plural)} />
          </button>
        )}
      </div>
      <button type="button" class="row__de" aria-expanded={open} onClick={(ev) => (ev.stopPropagation(), setNote(false), select(open ? null : i))}>
        <Both text={now} />
        {!same(now, i.de) && (
          <span class="was">
            <Both text={i.de} />
          </span>
        )}
        {e?.note && !open && <span class="note">{e.note}</span>}
      </button>
      <div class="row__do">
        <Pass i={i} />
        {!open && (
          <button type="button" class="quiet" onClick={(ev) => (ev.stopPropagation(), setNote(true), select(i))}>
            {i.alt.length ? (i.alt.length > 1 ? `${i.alt.length} Varianten` : '1 Variante') : 'Anmerkung'}
          </button>
        )}
      </div>
      {meaning && <Meaning text={plain(i.uk)} />}
      {open && <Editor key={String(note)} i={i} note={note && !i.alt.length} />}
    </li>
  );
}

function WordTile({ i }: { i: Item }) {
  const open = selected.value === i.id;
  const e = entries.value.get(i.id);
  const now = textOf(i) as string;
  return (
    <li id={`row-${i.id}`} class={['tile', open && 'is-open', e?.ok && 'is-done'].filter(Boolean).join(' ')}>
      <button type="button" class="tile__word" aria-expanded={open} onClick={() => select(open ? null : i)}>
        {now}
        {e?.note && <span class="note">{e.note}</span>}
      </button>
      <button type="button" class="tile__ok" aria-pressed={!!e?.ok} aria-label={`${now}: passt`} onClick={() => approve(i)}>
        <Tick />
      </button>
      {open && <Editor i={i} note={false} />}
    </li>
  );
}

/* ─────────────────────────── An area ─────────────────────────── */

function Rules({ a }: { a: Area }) {
  const all = a.items.filter((i) => i.key?.startsWith(`${a.id}.rules.`) && !/\.rules\.title$/.test(i.key) && typeof i.de === 'string' && !/\{/.test(i.de));
  if (!all.length) return null;
  const isHead = (i: Item) => /(\.(h|head)|title)$/i.test(i.key!);
  // «Nacht.» before its text, a question before its answer.
  const keys = new Set(all.map((i) => i.key));
  const isLead = (i: Item) => /Q$/.test(i.key!) || keys.has(`${i.key}Text`);
  return (
    <details class="rules" open={progress.value.get(a.id)!.done === 0}>
      <summary>So wird gespielt</summary>
      <div class="rules__text">
        {all.map((i) => {
          const text = textOf(i) as string;
          return isHead(i) ? (
            <h3 key={i.id} onClick={() => reveal(i)}>
              {text}
            </h3>
          ) : (
            <p key={i.id} class={isLead(i) ? 'rules__lead' : undefined} onClick={() => reveal(i)}>
              {text}
            </p>
          );
        })}
      </div>
    </details>
  );
}

const number = (n: number) => n.toLocaleString('de-DE');

function Table() {
  const from = pageNow.value * size.value;
  const shown = rows.value.slice(from, from + size.value);
  const searching = !!query.value.trim();
  const blocks: { group: string; items: Item[] }[] = [];
  for (const i of shown) {
    const name = searching ? '' : i.group;
    if (blocks.at(-1)?.group !== name) blocks.push({ group: name, items: [] });
    blocks.at(-1)!.items.push(i);
  }
  const open = shown.filter((i) => !entries.value.get(i.id)?.ok && !faults(i, textOf(i)).length);
  const turn = (to: number) => {
    place.value = { ...place.value, page: to };
    later();
    document.querySelector('.desk')!.scrollTo({ top: 0 });
  };
  return (
    <>
      {!shown.length && <p class="empty">{searching ? 'Nichts gefunden.' : place.value.show === 'offen' ? 'Hier ist alles geprüft.' : 'Hier ist nichts.'}</p>}
      {blocks.map((b) => (
        <section key={b.group}>
          {b.group && <h2>{b.group}</h2>}
          {b.items.every(isWord) ? (
            <ul class="tiles">
              {b.items.map((i) => (
                <WordTile key={i.id} i={i} />
              ))}
            </ul>
          ) : (
            <ul class="rows">
              {b.items.map((i) => (
                <Row key={i.id} i={i} where={searching} />
              ))}
            </ul>
          )}
        </section>
      ))}
      {shown.length > 0 && (
        <div class="foot">
          {open.length > 1 && !searching && (
            <button type="button" class="pass" onClick={() => approveAll(open)}>
              {`Ganze Seite passt (${number(open.length)})`}
            </button>
          )}
          {pages.value > 1 && (
            <div class="pager">
              <button type="button" class="quiet" disabled={!pageNow.value} onClick={() => turn(pageNow.value - 1)}>
                Zurück
              </button>
              <span>{`Seite ${number(pageNow.value + 1)} von ${number(pages.value)}`}</span>
              <button type="button" class="quiet" disabled={pageNow.value >= pages.value - 1} onClick={() => turn(pageNow.value + 1)}>
                Weiter
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}

const ABOUT: Record<string, string> = {
  core: 'Alles, was in mehreren Spielen gleich ist: das Menü, das Weitergeben des Handys, die Räume, die Einstellungen.',
  suche: 'Wörter, mit denen die Leute ein Spiel suchen könnten. Zu sehen sind sie nirgends. Fehlt dir eins, schreib es mit Komma dazu.',
  vorrat: 'Wörter und Sätze, die noch nirgends vorkommen, aber bald gebraucht werden könnten.',
};

function AreaPage({ a }: { a: Area }) {
  const p = progress.value.get(a.id)!;
  return (
    <>
      <header class="head">
        <h1>{a.name}</h1>
        <p class="head__done">{p.done === p.all ? 'Alles geprüft' : `${number(p.done)} von ${number(p.all)} geprüft`}</p>
      </header>
      {ABOUT[a.id] && <p class="about">{ABOUT[a.id]}</p>}
      <Rules a={a} />
      <div class="tools">
        <div class="shows" role="radiogroup" aria-label="Was zeigen">
          {SHOWS.map(([id, name]) => (
            <button type="button" role="radio" aria-checked={place.value.show === id} onClick={() => go({ show: id })}>
              {name}
            </button>
          ))}
        </div>
        {a.groups.length > 1 && (
          <select class="groups" aria-label="Abschnitt" value={place.value.group} onChange={(e) => go({ group: e.currentTarget.value })}>
            <option value="">Alle Abschnitte</option>
            {a.groups.map((g) => (
              <option value={g}>{g}</option>
            ))}
          </select>
        )}
      </div>
      <Table />
    </>
  );
}

/* ─────────────────────────── Start and files ─────────────────────────── */

function Folder() {
  const f = folder.value;
  const file = useRef<HTMLInputElement>(null);
  return (
    <div class="folder">
      {f.state === 'none' && (
        <>
          <p>Zeig der Seite einmal den Ordner, in dem sie liegt. Dann speichert sie deine Korrekturen von selbst daneben. Der Browser fragt dabei, ob sie dort schreiben darf.</p>
          <button type="button" class="pass" onClick={() => void pickFolder()}>
            Ordner wählen
          </button>
        </>
      )}
      {f.state === 'asleep' && (
        <>
          <p>{`Den Ordner „${f.name}“ kennt die Seite noch. Nach jedem Schließen braucht der Browser aber neu deine Erlaubnis.`}</p>
          <button type="button" class="pass" onClick={() => void wakeFolder()}>
            Weiter dort speichern
          </button>
        </>
      )}
      {f.state === 'ready' && (
        <>
          <p>{`Gespeichert wird in „${f.name}“: in korrekturen.json steht, was du freigegeben hast, in zwischenstand.json alles andere.`}</p>
          {f.elsewhere && <p class="bad">{`In diesem Ordner liegt ${PAGE_FILE} nicht. Falls es der falsche ist, wähl einen anderen.`}</p>}
          <button type="button" class="quiet" onClick={() => void pickFolder()}>
            Anderen Ordner wählen
          </button>
        </>
      )}
      {f.state === 'gone' && (
        <>
          <p class="bad">In den Ordner lässt sich gerade nicht schreiben. Im Browser ist alles noch da.</p>
          <button type="button" class="pass" onClick={() => void pickFolder()}>
            Ordner neu wählen
          </button>
        </>
      )}
      {f.state === 'impossible' && <p>Dieser Browser darf nicht in einen Ordner schreiben; Chrome und Edge können es. Deine Arbeit bleibt hier im Browser. Lade am Ende die Datei herunter und leg sie neben die Seite.</p>}
      <p class="folder__more">
        <button type="button" class="quiet" onClick={() => download()}>
          korrekturen.json herunterladen
        </button>
        <button type="button" class="quiet" onClick={downloadAll}>
          Zwischenstand herunterladen
        </button>
        <button type="button" class="quiet" onClick={() => file.current!.click()}>
          Zwischenstand öffnen
        </button>
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => e.currentTarget.files?.[0] && void bring(e.currentTarget.files[0])} />
      </p>
    </div>
  );
}

function Start() {
  return (
    <div class="start">
      <header class="head">
        <h1>Klingt das deutsch?</h1>
      </header>
      <p class="about">Das hier sind neun Partyspiele aus der Ukraine, neu erzählt auf Deutsch. Sag uns, was du so nie sagen würdest. Du kannst alles spielen und alles umschreiben.</p>
      <ol class="steps">
        <li>
          <h2>Speicherort</h2>
          <Folder />
        </li>
        <li>
          <h2>Lesen und abhaken</h2>
          <p>Links wählst du ein Spiel. Stimmt ein Text, klick auf „Passt“. Stimmt er nicht, klick ihn an und schreib ihn um; manchmal stehen auch schon Varianten da. Erst mit „Passt“ kommt er in die Datei. Was du auslässt, bleibt einfach offen.</p>
          <p>Mit Strg und Enter gibst du einen Text frei und springst zum nächsten.</p>
        </li>
        <li>
          <h2>Sehen, wo er steht</h2>
          <p>In der Mitte siehst du jeden Text auf dem Bildschirm, auf dem er vorkommt, auch deine Änderung. Probier über dem Handy eine kleinere Größe aus. Verrutscht etwas oder passt es nicht rein, schreib es in die Anmerkung.</p>
        </li>
        <li>
          <h2>Selbst spielen</h2>
          <p>
            Über dem Handy auf{' '}
            <button type="button" class="inline" onClick={() => show('play')}>
              Spielen
            </button>{' '}
            umschalten. Bots übernehmen die anderen Plätze, auf einem Handy oder in einem Raum. Mit „Text wählen“ tippst du im Spiel auf einen Text und landest in seiner Zeile.
          </p>
          <p>Mit Freunden geht es auch: Sie öffnen eine Kopie dieses Ordners auf ihrem Computer und geben deinen Raumcode ein. Dafür braucht ihr Internet, sonst nicht. Der Link und der QR-Code im Raum führen zur ukrainischen Ausgabe.</p>
        </li>
        <li>
          <h2>Zurückschicken</h2>
          <p>Schick uns die Datei korrekturen.json, gern auch zwischendurch. Du kannst die Seite jederzeit schließen und später weitermachen.</p>
        </li>
      </ol>
    </div>
  );
}

function Mine() {
  const all = [...entries.value].map(([id, e]) => ({ i: byId.get(id)!, e })).sort((a, b) => b.e.at - a.e.at);
  const changed = all.filter((x) => x.e.text !== undefined || x.e.note);
  const ready = all.filter((x) => x.e.ok);
  const drafts = changed.filter((x) => x.e.text !== undefined && !x.e.ok);
  return (
    <>
      <header class="head">
        <h1>Meine Korrekturen</h1>
        <p class="head__done">{`${number(ready.length)} freigegeben`}</p>
      </header>
      <Folder />
      {drafts.length > 0 && <p class="about">{drafts.length === 1 ? 'Eine Änderung ist noch nicht freigegeben und steht deshalb nicht in der Datei.' : `${number(drafts.length)} Änderungen sind noch nicht freigegeben und stehen deshalb nicht in der Datei.`}</p>}
      <ul class="rows">
        {changed.slice(0, 300).map(({ i }) => (
          <Row key={i.id} i={i} where />
        ))}
      </ul>
      {!changed.length && <p class="empty">Noch nichts geändert.</p>}
    </>
  );
}

/* ─────────────────────────── The whole ─────────────────────────── */

function Saved() {
  const f = folder.value;
  const time = savedAt.value && new Date(savedAt.value).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  const go2 = () => go({ area: 'start' });
  if (!keptHere.value && f.state !== 'ready')
    return (
      <button type="button" class="saved saved--bad" onClick={go2}>
        Der Browser speichert nichts. Wähl einen Ordner.
      </button>
    );
  return (
    <button type="button" class="saved" onClick={go2}>
      {f.state === 'ready' ? (time ? `Gespeichert um ${time}` : 'Ordner verbunden') : f.state === 'asleep' ? 'Ordner wieder verbinden' : f.state === 'gone' ? 'Ordner nicht erreichbar' : f.state === 'none' ? 'Ordner wählen' : 'Im Browser gespeichert'}
    </button>
  );
}

function Nav() {
  const item = (id: string, name: string, p?: { done: number; all: number }) => (
    <button type="button" key={id} class={`nav__area area-${id}`} aria-current={place.value.area === id && !query.value ? 'page' : undefined} onClick={() => ((query.value = ''), (watching.value = false), go({ area: id, group: '' }), document.querySelector('.desk')?.scrollTo({ top: 0 }))}>
      <span class="nav__name">{name}</span>
      {p && p.done > 0 && <span class="nav__done">{p.done === p.all ? <Tick /> : `${Math.max(1, Math.floor((100 * p.done) / p.all))}\u00a0%`}</span>}
    </button>
  );
  return (
    <nav class="nav" aria-label="Bereiche">
      <input class="search" type="search" placeholder="Text suchen" aria-label="In allen Texten suchen" value={query.value} onInput={(e) => ((query.value = e.currentTarget.value), (place.value = { ...place.value, page: 0 }))} />
      <div class="nav__list">
        {item('start', 'So geht’s')}
        {areas.map((a) => item(a.id, a.name, progress.value.get(a.id)))}
        {item('meine', 'Meine Korrekturen')}
      </div>
      <Saved />
    </nav>
  );
}

function Page() {
  const area = place.value.area;
  const a = areaNow.value;
  const room = useRef<HTMLDivElement>(null);
  useEffect(() => room.current!.append(quarters), []);
  return (
    <div class={`page area-${a && (GAMES as readonly string[]).includes(a.id) ? a.id : 'core'}`}>
      <Nav />
      <Stage onPick={(x, y) => itemsAt(x, y)} onFound={reveal} watching={watching} />
      <main class="desk" inert={watching.value}>
        {query.value.trim() ? (
          <>
            <header class="head">
              <h1>{`„${query.value.trim()}“`}</h1>
              <p class="head__done">{`${number(rows.value.length)} Treffer`}</p>
            </header>
            <Table />
          </>
        ) : area === 'meine' ? (
          <Mine />
        ) : a ? (
          <AreaPage key={a.id} a={a} />
        ) : (
          <Start />
        )}
      </main>
      <div class={watching.value && crew.value.length ? 'bots is-shown' : 'bots'} ref={room} inert={!watching.value} />
    </div>
  );
}

quarters.className = 'bots__all';
effect(() => {
  if (!crew.value.length) watching.value = false;
});
window.addEventListener('pagehide', () => void saveFiles());
void begin().then(() => {
  const at = place.peek();
  if (!areas.some((a) => a.id === at.area) && at.area !== 'meine') place.value = { ...at, area: 'start' };
  render(<Page />, document.getElementById('page')!);
});

// For the tests and for recording the screens (scripts/review-places.mjs).
Object.assign(window, { __page: { mine, areas, byId, entries, useFolder, saveFiles, target, tab, show, reveal, crew, call, room, setHelp, net, started, listen, snap, explore } });
