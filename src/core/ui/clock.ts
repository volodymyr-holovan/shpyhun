/** Clocks shared by the games: the reading, and a re-render while one runs. */
import { useEffect, useState } from 'preact/hooks';

/** 252 000 ms → «4:12»; never «0:00» while anything is left. */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** The time now; while `active` the caller is drawn again every `ms`. */
export function useNow(active: boolean, ms = 250): number {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!active) return;
    const tick = () => setTick((n) => n + 1);
    const id = setInterval(tick, ms);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [active, ms]);
  return Date.now(); // never an older reading: a clock that has just started would jump
}
