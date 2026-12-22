import { Alert } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';
import { ModuleScreen } from '@/components/ui/module-screen';

import { useArchiveAndLeave } from '../../components/use-archive-and-leave';
import { useKeptHabit } from '../../components/use-kept-habit';
import { useUpdateHabit } from '../../data/queries';
import { isMeasurable } from '../../domain/goal';
import { scheduleOf } from '../../domain/schedule';
import { TextButton } from '../home/components/text-button';
import { HabitForm } from '../new/components/habit-form';

/** Edit habit: the add form filled with the habit, plus Archive. Saves back to the list. */
export function HabitsEdit({ id }: { id: string }) {
  const { query: habits, habit, keep } = useKeptHabit(id);
  const update = useUpdateHabit();
  const archive = useArchiveAndLeave();
  const schedule = scheduleOf(habit ?? {});

  if (!habit) {
    return (
      <ModuleScreen id="habits-edit" title="Edit habit">
        {habits.isError && !habits.data ? (
          <ErrorState
            error={habits.error}
            onRetry={() => void habits.refetch()}
            testID="habits-edit-error"
          />
        ) : habits.data ? (
          <ThemedText role="alert" testID="habits-edit-missing">
            This habit no longer exists.
          </ThemedText>
        ) : (
          <LoadingState testID="habits-edit-loading" />
        )}
      </ModuleScreen>
    );
  }

  const confirmArchive = (leave: (navigate: () => void) => void) =>
    Alert.alert(
      'Archive habit?',
      'It leaves your list. Its history is kept and you can restore it.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Archive',
          style: 'destructive',
          onPress: () => {
            keep(habit);
            archive(habit, leave);
          },
        },
      ],
    );

  return (
    // Keyed by id: opening another habit on the same screen starts a fresh form.
    <HabitForm
      key={id}
      testID="habits-edit"
      title="Edit habit"
      initial={{
        name: habit.name,
        emoji: habit.emoji,
        timeOfDay: habit.timeOfDay,
        color: habit.color ?? undefined,
        quit: habit.quit ? true : undefined,
        reminderTime: habit.reminderTime ?? undefined,
        schedule: schedule.type === 'daily' ? undefined : schedule,
        goal: isMeasurable(habit)
          ? {
              unit: habit.unit ?? '',
              target: habit.target ?? 0,
              aggregation: habit.aggregation,
            }
          : undefined,
      }}
      onSave={(draft, callbacks) => update.mutate({ id, ...draft }, callbacks)}
      isPending={update.isPending}
      isError={update.isError}
      footer={(leave) => (
        <TextButton
          label="Archive habit"
          onPress={() => confirmArchive(leave)}
          destructive
          testID="habits-edit-archive"
        />
      )}
    />
  );
}
