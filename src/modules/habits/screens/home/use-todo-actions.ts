import { Alert } from 'react-native';

import type { TimeOfDay } from '../../data/schema';
import {
  useAddTodo,
  useDeleteTodo,
  useMoveTodo,
  useToggleTodo,
  useUpdateTodo,
} from '../../data/todo-queries';
import { newHabitId } from '../../domain/habits';
import type { Todo } from '../../domain/todos';

/**
 * What the Habits list does with to-dos. Every change is optimistic like the checks: a failure
 * rolls back and offers a retry; a delete offers Undo.
 */
export function useTodoActions({
  today,
  todos,
  onUndo,
  onEdited,
}: {
  today: string;
  todos: readonly Todo[] | undefined;
  onUndo: (undo: { message: string; run: () => void }) => void;
  onEdited: () => void;
}) {
  const addTodo = useAddTodo();
  const toggleTodo = useToggleTodo();
  const deleteTodo = useDeleteTodo();
  const moveTodo = useMoveTodo();
  const updateTodo = useUpdateTodo();

  const retryTodo = (again: () => void) => ({
    onError: () =>
      Alert.alert("Couldn't save", 'Your change was not saved. Please try again.', [
        { text: 'Cancel', style: 'cancel' as const },
        { text: 'Try again', onPress: again },
      ]),
  });
  const saveTodoDone = (id: string, done: boolean) =>
    toggleTodo.mutate(
      { id, done },
      retryTodo(() => saveTodoDone(id, done)),
    );
  const removeTodoItem = (id: string) => {
    const todo = todos?.find((item) => item.id === id);
    deleteTodo.mutate(id, {
      ...retryTodo(() => removeTodoItem(id)),
      onSuccess: () => {
        if (!todo) return;
        const { title, date, timeOfDay } = todo;
        onUndo({
          message: 'To-do deleted',
          run: () => addTodo.mutate({ id, title, date, timeOfDay }),
        });
      },
    });
  };
  const moveTodoToToday = (id: string) =>
    moveTodo.mutate(
      { id, date: today },
      retryTodo(() => moveTodoToToday(id)),
    );
  const saveTodoEdit = (id: string, edit: { title: string; timeOfDay: TimeOfDay }) => {
    onEdited();
    updateTodo.mutate(
      { id, ...edit },
      retryTodo(() => saveTodoEdit(id, edit)),
    );
  };
  const addNewTodo = (draft: { title: string; timeOfDay: TimeOfDay }) => {
    const todo = { id: newHabitId(), date: today, ...draft };
    addTodo.mutate(
      todo,
      retryTodo(() => addNewTodo(draft)),
    );
  };

  return { saveTodoDone, removeTodoItem, moveTodoToToday, saveTodoEdit, addNewTodo };
}
