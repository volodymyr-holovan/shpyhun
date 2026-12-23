/** The clock of one phone: kept with the game (logic/offline.ts), so covering its screen only stops it. */
import { useEffect } from 'preact/hooks';
import { useNow } from '../../../../core/ui/clock';
import { useClockSounds } from '../../../../core/ui/device';
import { clockAdd, clockAway, clockBack, clockEnter, clockHold, clockLeft, clockToggle } from '../../logic/offline';
import { act, play } from '../../state/store';
import { ClockFace } from './parts';

/** `scene` names the moment the clock belongs to: a new scene starts a new clock, the same one goes on. */
export function TableClock({ scene, seconds, label }: { scene: string; seconds: number; label: string }) {
  useEffect(() => {
    act((s) => clockEnter(s, scene, seconds, Date.now()));
    return () => act((s) => clockHold(s, scene, Date.now()));
  }, [scene, seconds]);
  useEffect(() => {
    const vis = () => act((s) => (document.visibilityState === 'visible' ? clockBack : clockAway)(s, Date.now()));
    const hide = () => act((s) => clockAway(s, Date.now()));
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('pagehide', hide);
    return () => {
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('pagehide', hide);
    };
  }, []);
  const c = play.value?.clock;
  const mine = c?.key === scene ? c : null;
  const running = !!mine && mine.ends !== null;
  const now = useNow(running);
  const left = mine ? clockLeft(mine, now) : seconds * 1000;
  useClockSounds(left, running);
  return (
    <ClockFace
      left={left}
      running={running}
      label={label}
      onToggle={() => act((s) => clockToggle(s, Date.now()))}
      onMinute={() => act((s) => clockAdd(s, Date.now()))}
    />
  );
}
