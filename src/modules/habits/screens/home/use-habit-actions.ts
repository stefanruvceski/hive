import { router } from 'expo-router';
import { Alert } from 'react-native';

import { type OfferUndo, askRetry } from './use-undo';
import {
  type Habit,
  type HabitRestore,
  useArchiveHabit,
  useCreateHabit,
  useRestoreHabit,
  useSetAmount,
  useSetCompletion,
} from '../../data/queries';
import { useReorder } from '../../data/reorder-queries';
import { nextAmount } from '../../domain/goal';
import type { Change } from '../../domain/reorder';
import { pickSuggestions } from '../../domain/suggestions';

const openHabit = (id: string) => router.push({ pathname: '/habits/details/[id]', params: { id } });
const editHabit = (id: string) => router.push({ pathname: '/habits/[id]', params: { id } });

/**
 * What the Habits list does with habits, for the day it shows (`date`). Every change is optimistic:
 * the row changes at once, and a failed write rolls back and offers a retry (07 §2).
 */
export function useHabitActions({ date, onUndo }: { date: string; onUndo: OfferUndo }) {
  const { mutate: setCompletion } = useSetCompletion();
  const { mutate: setAmount } = useSetAmount();
  const { mutate: archive } = useArchiveHabit();
  const { mutate: restore } = useRestoreHabit();
  const { mutate: reorder } = useReorder();
  const { mutateAsync: createHabit } = useCreateHabit();

  const save = (change: { habitId: string; date: string; done: boolean }) =>
    setCompletion(change, { onError: () => askRetry(() => save(change)) });

  const saveAmount = (change: { habitId: string; date: string; amount: number | null }) =>
    setAmount(change, { onError: () => askRetry(() => saveAmount(change)) });

  const putBack = (habit: HabitRestore) =>
    restore(habit, {
      onError: () =>
        askRetry(
          () => putBack(habit),
          "Couldn't restore",
          'The habit is still archived. Please try again.',
        ),
    });

  const archiveHabit = ({ id, position }: Pick<Habit, 'id' | 'position'>) =>
    archive(id, {
      onSuccess: () => onUndo({ message: 'Habit archived', run: () => putBack({ id, position }) }),
      onError: () =>
        askRetry(
          () => archiveHabit({ id, position }),
          "Couldn't archive",
          'The habit was not archived. Please try again.',
        ),
    });

  const saveOrder = (changes: Change[]) =>
    reorder(changes, { onError: () => askRetry(() => saveOrder(changes)) });

  /** One after the other, so they keep the order they were offered in. */
  const addSuggestions = (ids: ReadonlySet<string>): Promise<void> =>
    pickSuggestions(ids)
      .reduce<Promise<unknown>>(
        (before, habit) => before.then(() => createHabit(habit)),
        Promise.resolve(),
      )
      .then(
        () => undefined,
        () => Alert.alert("Couldn't add", 'The habits were not added. Please try again.'),
      );

  return {
    onToggle: (habitId: string, done: boolean) => save({ habitId, date, done }),
    onAddAmount: (habit: Habit, amount: number | undefined) =>
      saveAmount({ habitId: habit.id, date, amount: nextAmount(habit, amount) }),
    saveAmount: (habitId: string, amount: number | null) => saveAmount({ habitId, date, amount }),
    onOpen: openHabit,
    onEdit: editHabit,
    onArchive: archiveHabit,
    saveOrder,
    addSuggestions,
  };
}
