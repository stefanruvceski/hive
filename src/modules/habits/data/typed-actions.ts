import { showSnackbar } from '@/components/ui/snackbar';
import { useToday } from '@/hooks/use-today';
import { noActions, type TypedAction } from '@/utils/typed-action';

import { useCompletions, useHabits, useSetCompletion } from './queries';
import { useAddTodo, useDeleteTodo } from './todo-queries';
import { doneDatesFor } from '../domain/goal';
import { newHabitId } from '../domain/habits';
import { weekStart } from '../domain/schedule';
import { dueOn } from '../domain/today';
import { matchOpenHabits, readTypedTodo } from '../domain/typed';

const failed = () => showSnackbar({ message: 'That was not saved. Try again.', tone: 'error' });

/** In Search: a habit still open today is ticked off, and "todo call mom" adds a to-do. */
export function useHabitsTypedActions(text: string): readonly TypedAction[] {
  const today = useToday();
  const habits = useHabits().data;
  const completions = useCompletions(weekStart(today)).data;
  const setDone = useSetCompletion();
  const add = useAddTodo();
  const remove = useDeleteTodo();

  const title = readTypedTodo(text);
  if (title !== null) {
    return [
      {
        id: 'habits-todo',
        title: `Add to-do: ${title}`,
        detail: 'Today',
        run: () => {
          const id = newHabitId();
          void add.mutateAsync({ id, title, date: today, timeOfDay: 'anytime' }).then(
            () =>
              showSnackbar({
                message: `To-do added: ${title}.`,
                actionLabel: 'Undo',
                onAction: () => remove.mutate(id),
              }),
            failed,
          );
        },
      },
    ];
  }
  if (!habits || !completions) return noActions;
  const done = doneDatesFor(habits, completions);
  const open = dueOn(habits, completions, today).filter((habit) => !done.get(habit.id)?.has(today));
  return matchOpenHabits(text, open).map((habit) => ({
    id: `habits-done-${habit.id}`,
    title: `Mark done: ${habit.name}`,
    detail: `${habit.emoji} Habit, today`,
    run: () =>
      void setDone.mutateAsync({ habitId: habit.id, date: today, done: true }).then(
        () =>
          showSnackbar({
            message: `${habit.name} is done.`,
            actionLabel: 'Undo',
            onAction: () => setDone.mutate({ habitId: habit.id, date: today, done: false }),
          }),
        failed,
      ),
  }));
}
