/**
 * A game that goes round the table (docs/concepts/05-deal-flow-v2.md): the band of its pages, a player's
 * cover with what waits under it, and the page on which one writes. The same in every such game and, but
 * for the band, in a room; the guards and the fixed places live here.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, FitText, IconButton, Say } from './components';
import { Course, PeopleRow, type CourseOf } from './course';
import { HANDOVER_GUARD_MS, PASS_AFTER_RELEASE_MS, PASS_MIN_VIEW_MS, RevealPad, useReveal } from './deal';
import { useKeyboardRoom } from './keyboard';
import { NameSheet } from './pass-round';
import type { PeopleProps } from './people';
import { RoleCardCover } from './role-card';
import { cleanLine } from '../logic/text';
import { NAME_MAX, roster } from '../state/roster';
import { t } from '../i18n';
import '../styles/turn.css';

/** What the big button of an open page may know: from when on it takes a tap, and how to hide the page. */
export interface Opened {
  armAt: number;
  hide: () => void;
}

/** The top of every page of a game on one phone: a quiet line, and ⋯ in the corner. */
export function TableBand({ text, course, still, onMenu, start, children }: { text?: ComponentChildren; /** Instead of the line: the course of the game, with the line for those who hear it. */ course?: CourseOf; still?: boolean; onMenu?: () => void; start?: ComponentChildren; children?: ComponentChildren }) {
  return (
    <div class="band">
      {start}
      {course ? (
        <Course of={course} said={text} still={still} />
      ) : (
        <span class="band__meta" dir="auto">
          {text}
        </span>
      )}
      {children}
      {onMenu && <IconButton icon="more" label={t('core.deal.menu')} class="icon-btn--menu band__end" onClick={onMenu} />}
    </div>
  );
}

/** ⋯ and «back»: the cover comes back first, for what lies under it is a secret (and it is kept). */
export const coverUp = (): void => void window.dispatchEvent(new Event('blur'));

/**
 * One turn under a cover. Mount one per turn (`key`): that is the moment the phone reached them. Nothing of
 * `children` is on the page until the cover is opened.
 */
export function CoverTurn({
  band,
  above,
  name,
  hint = t('core.deal.hintOthers'),
  art,
  word,
  onOpen,
  onName,
  people,
  children,
}: {
  band: ComponentChildren;
  /** The state of the game between the band and the card. */
  above?: ComponentChildren;
  name: string;
  hint?: ComponentChildren;
  art?: ComponentChildren;
  /** On the pad that opens it. */
  word: string;
  onOpen?: () => void;
  /** A seat without a name: a player may write one before looking. */
  onName?: (name: string) => void;
  /** Everybody the phone goes round in this round, and who has it now. */
  people?: { names: readonly string[]; now: number };
  children: (r: Opened) => ComponentChildren;
}) {
  const [guardUntil, setGuardUntil] = useState(() => performance.now() + HANDOVER_GUARD_MS);
  const [naming, setNaming] = useState(false);
  const r = useReveal({ persist: true, onShow: () => onOpen?.(), disabledUntil: naming ? Infinity : guardUntil });
  const closeNaming = () => {
    setNaming(false);
    // The tap that closed the sheet must not open what lies under it.
    setGuardUntil(performance.now() + HANDOVER_GUARD_MS);
  };
  if (r.shown) return <>{children({ armAt: Math.max(r.shownAt! + PASS_MIN_VIEW_MS, r.releasedAt! + PASS_AFTER_RELEASE_MS), hide: r.hide })}</>;
  return (
    <div class="play deal deal--cover">
      {band}
      {above}
      <div class="deal__stage">
        <RoleCardCover art={art}>
          <div class="cover__name">
            <FitText text={name} max={88} min={30} />
          </div>
          <p class="cover__hint">{hint}</p>
          {onName && (
            <button type="button" class="link cover__write" onClick={() => setNaming(true)}>
              {t('core.deal.writeName')}
            </button>
          )}
        </RoleCardCover>
      </div>
      <div class="deal__controls">
        {people && <PeopleRow {...people} />}
        <RevealPad pad={r.padProps} shown={false} pressing={r.pressing} word={word} />
      </div>
      {onName && (
        <NameSheet
          open={naming}
          onClose={closeNaming}
          onSave={(text) => {
            const clean = cleanLine(text, NAME_MAX);
            if (clean) onName(clean);
            closeNaming();
          }}
        />
      )}
    </div>
  );
}

/**
 * The page on which one writes: what it is about, a field or two, and the button. While the keyboard is
 * open all of it stands in the room that is left.
 */
export function WritePage({
  band,
  children,
  lines,
  n = 1,
  max,
  ask,
  long,
  rows = long ? 3 : 1,
  locked,
  onLines,
  note,
  action,
}: {
  band: ComponentChildren;
  /** What one writes about. */
  children: ComponentChildren;
  lines: readonly string[];
  /** How many fields. */
  n?: number;
  max: number;
  /** In an empty field; one for each. */
  ask: readonly string[];
  /** A sentence and not a word. */
  long?: boolean;
  rows?: number;
  locked?: boolean;
  onLines: (lines: string[]) => void;
  /** Why it cannot be handed on as it is. A page that may say so gives '' until then: the row is kept free. */
  note?: string;
  action: ComponentChildren;
}) {
  const page = useRef<HTMLDivElement>(null);
  useKeyboardRoom(page);
  // The tap that opened the page brings the keyboard as well, where the system lets it.
  useEffect(() => {
    const first = page.current?.querySelector<HTMLTextAreaElement>('textarea');
    if (first && !first.disabled && !first.value) first.focus({ preventScroll: true });
  }, []);
  const set = (i: number, text: string) => onLines(Array.from({ length: n }, (_, k) => (k === i ? text : (lines[k] ?? ''))));
  return (
    <div class="play write" ref={page}>
      {band}
      <div class="write__about">{children}</div>
      <div class="write__fields">
        {Array.from({ length: n }, (_, i) => (
          <textarea
            key={i}
            class={long ? 'field write__field write__field--long' : 'field write__field'}
            rows={rows}
            value={lines[i] ?? ''}
            maxLength={max}
            placeholder={ask[i] ?? ask[0]}
            aria-label={ask[i] ?? ask[0]}
            autocomplete="off"
            autocapitalize="sentences"
            enterkeyhint={i + 1 < n ? 'next' : 'done'}
            name={`shp-line-${i}`}
            disabled={locked}
            onInput={(e) => set(i, (e.currentTarget as HTMLTextAreaElement).value.replace(/\s*\n\s*/g, ' '))}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              e.preventDefault();
              const next = (e.currentTarget as HTMLElement).nextElementSibling as HTMLElement | null;
              if (next) next.focus();
              else (e.currentTarget as HTMLElement).blur();
            }}
          />
        ))}
      </div>
      {note !== undefined && (
        <p class="write__note" role="alert">
          {note}
        </p>
      )}
      <div class="dock">{action}</div>
    </div>
  );
}

/** The game was closed somewhere else (another tab, «reset everything»). */
export function EndedPage({ onHome }: { onHome: () => void }) {
  return (
    <div class="play">
      <div class="band" />
      <h1 class="big">{t('core.deal.ended')}</h1>
      <div class="dock">
        <Button kind="primary" block onClick={onHome}>
          {t('core.deal.toHome')}
        </Button>
      </div>
    </div>
  );
}

/* ─────────────────────────── Who plays, said on a setup page ─────────────────────────── */

/** «Оля, Тарас та ще 2». */
export function listSome(names: readonly string[], show = 2): string {
  const head = names.slice(0, show).join(t('core.people.listJoin'));
  return names.length > show ? t('core.people.listMore', { names: head, n: names.length - show }) : head;
}

export function PeopleSaid({ people, players, onOpen }: { people: PeopleProps; players: readonly string[]; onOpen: () => void }) {
  return people.useNames && players.length > 0 ? (
    <Say text={t(players.length === 1 ? 'core.people.sayOneName' : 'core.people.sayNames')} value={listSome(players)} onClick={onOpen} />
  ) : (
    <Say text={t('core.people.sayNoNames')} value={t('core.people.sayNoNamesValue')} onClick={onOpen} />
  );
}

/** Why the game cannot begin yet, or ''. */
export function tooFew({ count, min }: Pick<PeopleProps, 'count' | 'min'>): string {
  if (count >= min) return '';
  return t(roster.value.length < min ? 'core.people.addNames' : 'core.people.markMore', { min });
}
