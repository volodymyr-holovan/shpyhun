/**
 * The course of a game (docs/concepts/25-clearer-play.md §3): a strip at the top of every page of it, with what has
 * been, the present turn and what comes, to be swiped; a tap opens all of it, and the way to end the game there and
 * count. It tells only what the whole table knows.
 */
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Button, Sheet } from './components';
import { Icon } from './icons';
import { t } from '../i18n';
import '../styles/course.css';

export interface CourseStep {
  /** Who or what: a name, a team, «Ніч 2». */
  label: string;
  /** What came of it, in a word or a number. */
  note?: string;
  /** Won or lost, where that says it all. */
  mark?: 'good' | 'bad';
  /** The name in the list of all, where the strip has room for a number only. */
  full?: string;
  /** Only in the list: the word that was guessed. */
  more?: string;
}
export interface CourseOf {
  steps: readonly CourseStep[];
  /** The present one; everything before it is over. */
  now: number;
  /** Ends the game as if it had been played out. Missing while there is nothing to count. */
  onFinish?: () => void;
  /** «Завершити й порахувати», unless there is nothing to count but something to show. */
  finishLabel?: string;
  /** Said before it, where an unfinished round would be lost. */
  finishNote?: string;
  /** `plain`: the names carry their numbers («Ніч 2»); `now`: nothing is known of the others but their number. */
  list?: 'plain' | 'now';
  /** Under the list: the points so far. */
  more?: ComponentChildren;
  /** «Перебіг гри», unless it says something else. */
  title?: string;
}

/** The phone goes round these people: who has had it, who has it now, who is next. */
export const roundOf = (names: readonly string[], now: number): CourseOf => ({
  title: t('core.course.people'),
  steps: names.map((label, i) => ({ label, mark: i < now ? 'good' : undefined })),
  now,
});

const Said = ({ s, all }: { s: CourseStep; all?: boolean }) => (
  <>
    <span class="course__label">{(all && s.full) || s.label}</span>
    {s.mark && <Icon name={s.mark === 'good' ? 'check' : 'close'} size={17} />}
    {s.note && <b class="course__note">{s.note}</b>}
    {all && s.more && <span class="course__more">{s.more}</span>}
  </>
);
const at = (i: number, now: number): string => (i < now ? 'is-past' : i === now ? 'is-now' : 'is-next');

/** The same people under a cover, where the strip at the top tells of the rounds. */
export const PeopleRow = ({ names, now }: { names: readonly string[]; now: number }) => (
  <div class="course-people">
    <Course of={roundOf(names, now)} />
  </div>
);

/** `still`: on a page with an open secret a tap does nothing. */
export function Course({ of, said, still }: { of: CourseOf; /** The same in one line, for those who hear it. */ said?: ComponentChildren; still?: boolean }) {
  const [open, setOpen] = useState(false);
  const row = useRef<HTMLOListElement>(null);
  const { steps, now } = of;
  // The present one stands at the left with the end of the one before it in sight.
  useLayoutEffect(() => {
    const el = row.current?.children[now] as HTMLElement | undefined;
    if (el && row.current) row.current.scrollLeft = Math.max(0, el.offsetLeft - (now ? Math.min(64, row.current.clientWidth * 0.24) : 0));
  }, [now, steps.length]);
  return (
    <>
      <div class="course" data-scrolls="" onClick={still ? undefined : () => setOpen(true)}>
        {said && <span class="course__said visually-hidden">{said}</span>}
        <ol class="course__row" ref={row} aria-hidden="true">
          {steps.map((s, i) => (
            <li key={i} class={`course__it ${at(i, now)}`}>
              <Said s={s} />
            </li>
          ))}
        </ol>
      </div>
      {!still && <CourseSheet open={open} onClose={() => setOpen(false)} of={of} />}
    </>
  );
}

export function CourseSheet({ open, onClose, of }: { open: boolean; onClose: () => void; of: CourseOf }) {
  const { steps, now, onFinish, finishLabel, finishNote, more } = of;
  const list = useRef<HTMLOListElement>(null);
  useLayoutEffect(() => {
    if (open) list.current?.querySelector('.is-now')?.scrollIntoView({ block: 'center' });
  }, [open]);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={of.title ?? t('core.course.title')}
      footer={
        <>
          {onFinish && finishNote && <p class="course__last">{finishNote}</p>}
          <div class={onFinish ? 'pair course__end' : undefined}>
            {onFinish && (
              <Button
                block
                onClick={() => {
                  onClose();
                  onFinish();
                }}
              >
                {finishLabel ?? t('core.course.finish')}
              </Button>
            )}
            <Button kind="primary" block onClick={onClose}>
              {t('core.course.on')}
            </Button>
          </div>
        </>
      }
    >
      {of.list === 'now' ? (
        <p class="course__here">{steps[now]?.label}</p>
      ) : (
        <ol class="course__list" ref={list}>
          {steps.map((s, i) => (
            <li key={i} class={at(i, now)} aria-current={i === now ? 'step' : undefined}>
              {!of.list && <span class="course__no">{i + 1}</span>}
              <Said s={s} all />
            </li>
          ))}
        </ol>
      )}
      {more}
    </Sheet>
  );
}
