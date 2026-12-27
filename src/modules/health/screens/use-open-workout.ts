import { useIsFocused } from 'expo-router';
import { useEffect, useRef } from 'react';

import { showSnackbar } from '@/components/ui/snackbar';

import { openWorkout } from './links';
import { type StartWorkout, useStartWorkout } from '../data/session-queries';

/**
 * Opens the day's workout: `open` starts one if there is none, `resume` goes back to one. Two quick
 * taps open it once, also when the second comes while the workout is still on its way in.
 */
export function useOpenWorkout() {
  const start = useStartWorkout();
  const focused = useIsFocused();
  const busy = useRef(false);

  useEffect(() => {
    // The card stays under the workout, and opens the next one too.
    if (focused) busy.current = false;
  }, [focused]);

  const once = (go: () => void) => {
    if (busy.current) return;
    busy.current = true;
    go();
  };
  const open = (workout: StartWorkout) =>
    once(() =>
      start.mutate(workout, {
        onSuccess: openWorkout,
        onError: () => {
          busy.current = false;
          showSnackbar({ message: 'The workout could not be opened.', tone: 'error' });
        },
      }),
    );
  const resume = (id: string) => once(() => openWorkout(id));
  return { open, resume, isPending: start.isPending };
}
