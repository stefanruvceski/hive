import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { useToday } from '@/hooks/use-today';
import { logAppError } from '@/lib/error-log';

import { useAddRepeats } from './data/queries';

/** Coming back to the app checks again at most this often: only a new day adds anything. */
const RECHECK_MS = 60 * 60 * 1000;

/** Runs `task` once the app is idle: the first screen must not wait for it. Returns its cancel. */
function whenIdle(task: () => void): () => void {
  if (typeof requestIdleCallback !== 'function') {
    const timer = setTimeout(task, 0);
    return () => clearTimeout(timer);
  }
  const handle = requestIdleCallback(task, { timeout: 5000 });
  return () => cancelIdleCallback(handle);
}

/**
 * Renders nothing; adds the copies repeating expenses owe, so balances and Home are right without
 * opening Split. Runs when the app opens, on a new day and on coming back to the app.
 */
export function SplitStartupSync() {
  const today = useToday();
  const { mutate } = useAddRepeats();
  // The last day it worked for, and when: a failed run is tried again on the next return.
  const done = useRef<{ day: string; at: number } | null>(null);

  useEffect(() => {
    const run = () =>
      mutate(today, {
        onSuccess: () => {
          done.current = { day: today, at: Date.now() };
        },
        onError: (error) => logAppError('split.repeats', error),
      });
    const cancel = whenIdle(run);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      const last = done.current;
      if (last?.day === today && Date.now() - last.at < RECHECK_MS) return;
      run();
    });
    return () => {
      cancel();
      subscription.remove();
    };
  }, [today, mutate]);

  return null;
}
