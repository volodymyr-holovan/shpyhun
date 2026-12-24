/**
 * An answer of the last screen: it lies closed and is turned over by its own guarded button. What it
 * says is not on the page until then. Styles: core/styles/stage.css.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { FitText } from './components';
import { GuardedButton } from './deal';
import { keyboardUser } from './taps';
import { t } from '../i18n';

export interface AnswerProps {
  shown: boolean;
  armAt?: number;
  onOpen?: () => void;
}

export function Answer({ word, note, aria, shown, armAt = 0, onOpen, children }: AnswerProps & { word: string; note?: string; aria: string; children: ComponentChildren }) {
  if (!shown)
    return (
      <GuardedButton armAt={armAt} class="answer answer--closed" aria={aria} onTap={() => onOpen?.()}>
        <span class="answer__what">{word}</span>
        <span class="answer__open">{t('core.deal.openAnswer')}</span>
      </GuardedButton>
    );
  return <OpenAnswer word={word} note={note} children={children} />;
}

function OpenAnswer({ word, note, children }: { word: string; note?: string; children: ComponentChildren }) {
  const ref = useRef<HTMLElement>(null);
  // The button that was here is gone: a keyboard or screen-reader user goes on from the answer.
  useEffect(() => {
    if (keyboardUser()) ref.current?.focus({ preventScroll: true });
  }, []);
  return (
    <section class="answer" ref={ref} tabIndex={-1}>
      <p class="answer__what">
        {word}
        {note && <span class="answer__set">{note}</span>}
      </p>
      {children}
    </section>
  );
}

/** Who it was: one large name, two side by side or under one another, more in columns. */
export function AnswerNames({ names, max = 72 }: { names: readonly string[]; max?: number }) {
  const n = names.length;
  return (
    <ul class={['answer__names', n > 1 && 'answer__names--some', n > 2 && 'answer__names--grid', n > 4 && 'answer__names--many'].filter(Boolean).join(' ')}>
      {names.map((name) => (
        <li key={name} dir="auto">
          <FitText text={name} max={n > 4 ? 26 : n > 1 ? 40 : max} min={20} />
        </li>
      ))}
    </ul>
  );
}

/** What it was: one word as large as its card lets it. */
export function AnswerWord({ text, max = 60, min = 20 }: { text: string; max?: number; min?: number }) {
  return (
    <div class="answer__place">
      <FitText text={text} max={max} min={min} />
    </div>
  );
}
