/** Pages of the bluffing games that only a room has: whom one waits for, and the vote of everybody at once. */
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { Button } from '../ui/components';
import { haptic } from '../ui/device';
import { StepButton } from '../screens/online/Step';
import { t } from '../i18n';
import type { Line } from './logic';
import { Lines, Page } from './pages';
import './room.css';

export interface Seat {
  /** Null: removed from the room. */
  pid: string | null;
  name: string;
  ready: boolean;
}

/** Who is ready and who is still at it, among those who are here. */
export function waiting(seats: readonly Seat[]): { ready: number; all: number; busy: string } {
  const here = seats.filter((s) => s.pid || s.ready);
  const busy = here.filter((s) => !s.ready);
  return { ready: here.length - busy.length, all: here.length, busy: busy.map((s) => s.name).join(', ') };
}

interface Base {
  band: ComponentChildren;
  seats: readonly Seat[];
  step: number;
  /** This phone's seat; −1: they came in the middle of a turn. */
  mine: number;
  /** The admin's way past the others, once most are ready. */
  onGo?: () => void;
}
const Go = ({ step, onGo }: Pick<Base, 'step' | 'onGo'>) => (onGo ? <StepButton step={step} label={t('bluff.online.go')} run={onGo} kind="secondary" /> : null);

/** Whoever has written, and whoever came in the middle. */
export function RoomWait({ band, seats, step, mine, onGo, about, state, children }: Base & { about: ComponentChildren; /** How many are ready, as the game draws it. */ state: (all: number, ready: number) => ComponentChildren; children?: ComponentChildren }) {
  const { ready, all, busy } = waiting(seats);
  return (
    <Page band={band} dock={<div class="bl-row"><Go step={step} onGo={onGo} /></div>}>
      {about}
      {state(all, ready)}
      <div aria-live="polite">
        <h1 class="bl-title">{t('bluff.online.ready', { n: ready, total: all })}</h1>
        {busy && <p class="lead bl-flush">{t('core.online.waitingFor', { names: busy })}</p>}
      </div>
      {mine < 0 && <p class="bl__note">{t('core.online.waitRound')}</p>}
      {children}
    </Page>
  );
}

export function RoomVote({ band, seats, step, mine, onGo, lines, own, picked, about, ask, pick, onVote }: Base & { lines: readonly Line[]; own: number; /** This phone's vote, or −1. */ picked: number; about: ComponentChildren; /** Over the list, and in the button while nothing is chosen. */ ask: string; pick: string; onVote: (line: number) => void }) {
  const [choice, setChoice] = useState(picked);
  const { busy } = waiting(seats);
  const guest = mine < 0;
  const done = picked >= 0 && choice === picked;
  return (
    <Page
      band={band}
      dock={
        guest || done ? (
          onGo ? (
            <Go step={step} onGo={onGo} />
          ) : (
            <p class="note online__wait">{busy ? t('core.online.waitingFor', { names: busy }) : t('core.online.waitRound')}</p>
          )
        ) : (
          <Button
            kind="primary"
            block
            disabled={choice < 0}
            onClick={() => {
              haptic(8);
              onVote(choice);
            }}
          >
            {choice < 0 ? pick : t('bluff.online.choose', { n: choice + 1 })}
          </Button>
        )
      }
    >
      <div class="bl-head">
        {about}
        <p class="bl__note">{done ? t('bluff.online.chosen', { n: picked + 1 }) : ask}</p>
      </div>
      <Lines lines={lines} own={own} picked={choice} onPick={guest ? undefined : setChoice} />
    </Page>
  );
}
