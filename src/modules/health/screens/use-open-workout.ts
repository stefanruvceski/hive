import { showSnackbar } from '@/components/ui/snackbar';
import { useSubmitGuard } from '@/hooks/use-submit-guard';

import { openWorkout } from './links';
import { type StartWorkout, useStartWorkout } from '../data/session-queries';

/** Opens the day's workout, started now if there is none; two quick taps open it once. */
export function useOpenWorkout() {
  const start = useStartWorkout();
  const guard = useSubmitGuard();
  const open = (workout: StartWorkout) =>
    guard((release) =>
      start.mutate(workout, {
        onSuccess: openWorkout,
        onError: () => showSnackbar({ message: 'The workout could not be opened.', tone: 'error' }),
        // The card stays under the workout, and starts the next one too.
        onSettled: release,
      }),
    );
  return { open, isPending: start.isPending };
}
