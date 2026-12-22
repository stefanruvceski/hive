import { useFormatDate } from '@/hooks/use-format-date';

import { type OfferUndo, askRetry } from './use-undo';
import type { TimeOfDay } from '../../data/schema';
import {
  type TodoMove,
  useAddTodo,
  useDeleteTodo,
  useMoveTodo,
  useRestoreTodos,
  useToggleTodo,
  useUpdateTodo,
} from '../../data/todo-queries';
import { newHabitId } from '../../domain/habits';
import { addDays } from '../../domain/schedule';
import type { Todo } from '../../domain/todos';

/**
 * What the Habits list does with to-dos. Every change is optimistic like the checks: a failure
 * rolls back and offers a retry. What makes a to-do leave the list (delete, another day, done from
 * Overdue) offers Undo, which puts back the whole row: its day, its place and whether it was done.
 */
export function useTodoActions({ today, onUndo }: { today: string; onUndo: OfferUndo }) {
  const { mutate: add } = useAddTodo();
  const { mutate: toggle } = useToggleTodo();
  const { mutate: remove } = useDeleteTodo();
  const { mutate: move } = useMoveTodo();
  const { mutate: update } = useUpdateTodo();
  const { mutate: restore } = useRestoreTodos();

  const formatDate = useFormatDate();

  const putBack = (todos: readonly Todo[]) =>
    restore(todos, { onError: () => askRetry(() => putBack(todos)) });

  const saveTodoDone = (todo: Todo, done: boolean) =>
    toggle({ id: todo.id, done }, { onError: () => askRetry(() => saveTodoDone(todo, done)) });

  const finishTodo = (todo: Todo) =>
    toggle(
      { id: todo.id, done: true },
      {
        onSuccess: () => onUndo({ message: 'To-do done', run: () => putBack([todo]) }),
        onError: () => askRetry(() => finishTodo(todo)),
      },
    );

  const deleteTodo = (todo: Todo) =>
    remove(todo.id, {
      onSuccess: () => onUndo({ message: 'To-do deleted', run: () => putBack([todo]) }),
      onError: () => askRetry(() => deleteTodo(todo)),
    });

  const moveTodos = (todos: readonly Todo[], date: string) => {
    const [first] = todos;
    if (!first) return;
    const change: TodoMove =
      todos.length === 1 ? { id: first.id, date } : { ids: todos.map(({ id }) => id), date };
    move(change, {
      onSuccess: () =>
        onUndo({
          message: date === today ? 'Moved to today' : 'Moved to tomorrow',
          run: () => putBack(todos),
        }),
      onError: () => askRetry(() => moveTodos(todos, date)),
    });
  };

  const saveTodoEdit = (id: string, edit: { title: string; timeOfDay: TimeOfDay; date?: string }) =>
    update({ id, ...edit }, { onError: () => askRetry(() => saveTodoEdit(id, edit)) });

  /** Adds it and returns its id, so the list can let the new row drop in. */
  const addTodo = (draft: { title: string; timeOfDay: TimeOfDay; date?: string }): string => {
    const todo = { id: newHabitId(), date: today, ...draft };
    add(todo, {
      // One for another day does not show up in today's list: say where it went.
      onSuccess: () => {
        if (todo.date !== today) {
          onUndo({ message: `Added for ${formatDate(todo.date)}`, run: () => remove(todo.id) });
        }
      },
      onError: () => askRetry(() => addTodo(draft)),
    });
    return todo.id;
  };

  return {
    saveTodoDone,
    finishTodo,
    deleteTodo,
    moveToToday: (todos: readonly Todo[]) => moveTodos(todos, today),
    moveToTomorrow: (todos: readonly Todo[]) => moveTodos(todos, addDays(today, 1)),
    saveTodoEdit,
    addTodo,
  };
}
