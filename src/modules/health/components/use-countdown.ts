import { useEffect, useEffectEvent, useState } from 'react';

import { secondsLeft } from '../domain/rest-timer';

const TICK_MS = 250;

/**
 * Whole seconds until `until` (a moment in ms), null without one. It is counted from the clock, so
 * a locked phone loses no time; `onEnd` runs once, when it gets to zero.
 */
export function useCountdown(until: number | null, onEnd?: () => void): number | null {
  const [now, setNow] = useState(() => Date.now());
  const end = useEffectEvent(() => onEnd?.());

  useEffect(() => {
    if (until === null) return;
    const tick = () => {
      const time = Date.now();
      // Drawn again only when the whole second changes, not at every look at the clock.
      setNow((old) => (secondsLeft(until, old) === secondsLeft(until, time) ? old : time));
      if (time < until) return;
      clearInterval(timer);
      end();
    };
    const timer = setInterval(tick, TICK_MS);
    return () => clearInterval(timer);
  }, [until]);

  // `now` can be from before this countdown began.
  return until === null ? null : secondsLeft(until, Math.max(now, until - 24 * 3_600_000));
}
