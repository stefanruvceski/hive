import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** Milliseconds from `now` to the start of the next hour (midnight is one of them). */
export function msToNextHour(now: Date): number {
  const next = new Date(now);
  next.setHours(now.getHours() + 1, 0, 0, 0);
  return next.getTime() - now.getTime();
}

/**
 * The current time, re-read whenever the app comes back to the foreground and at the start of each
 * hour while it is open — enough for text such as Home's greeting and date, which change on the hour
 * and at midnight. One timer, never a polling loop.
 */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setNow(new Date());
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    // Rescheduled from each new `now`, so it always aims at the next hour boundary.
    const timer = setTimeout(() => setNow(new Date()), msToNextHour(now) + 50);
    return () => clearTimeout(timer);
  }, [now]);

  return now;
}
