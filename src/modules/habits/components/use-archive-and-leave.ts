import { router } from 'expo-router';

import { showSnackbar } from '@/components/ui/snackbar';
import { useSubmitGuard } from '@/hooks/use-submit-guard';

import { useArchiveHabit, useRestoreHabit } from '../data/queries';
import { askRetry } from '../screens/home/use-undo';

type ArchivedHabit = { id: string; position: number };

const goNow = (navigate: () => void) => navigate();

/** Archives a habit from its own screens: goes back to the list and offers Undo there. */
export function useArchiveAndLeave() {
  const { mutate: archive } = useArchiveHabit();
  const { mutateAsync: restore } = useRestoreHabit();
  const guard = useSubmitGuard();

  const undo = (habit: ArchivedHabit) =>
    restore(habit).catch(() =>
      showSnackbar({
        message: "Couldn't restore the habit. It is in Archived habits.",
        tone: 'error',
      }),
    );

  const archiveAndLeave = (
    { id, position }: ArchivedHabit,
    /** A form's way out without its question about unsaved changes. */
    leave: (navigate: () => void) => void = goNow,
  ): void =>
    guard((release) =>
      archive(id, {
        onSuccess: () => {
          leave(() => router.dismissTo('/habits'));
          showSnackbar({
            message: 'Habit archived',
            actionLabel: 'Undo',
            onAction: () => void undo({ id, position }),
          });
        },
        onError: () => {
          release();
          askRetry(
            () => archiveAndLeave({ id, position }, leave),
            "Couldn't archive",
            'The habit was not archived. Please try again.',
          );
        },
      }),
    );
  return archiveAndLeave;
}
