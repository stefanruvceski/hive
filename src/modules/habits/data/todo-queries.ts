import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { eq, inArray, or } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { rollback } from '@/lib/optimistic';
import { toIsoDate } from '@/utils/format-date';

import { habitsKeys, habitsMutations, settle } from './keys';
import { cachedNextPosition, nextPosition } from './queries';
import { habitsTodos, type TimeOfDay } from './schema';
import {
  editTodo,
  moveTodosTo,
  putTodos,
  removeTodo,
  setTodoDone,
  type Todo,
} from '../domain/todos';

// Under the habits key, so one key-prefix invalidation also reaches them.
const allTodoKeys = habitsKeys.todos();
const todoKey = (today: string) => [...allTodoKeys, today] as const;

/** Every open to-do (what is overdue shows from it) and everything dated `today`, done or not. */
export const habitsTodosQuery = (today: string) =>
  queryOptions({
    queryKey: todoKey(today),
    queryFn: async (): Promise<Todo[]> =>
      getDb()
        .select()
        .from(habitsTodos)
        .where(or(eq(habitsTodos.done, false), eq(habitsTodos.date, today)))
        .all(),
  });

export function useTodos(today: string) {
  return useQuery(habitsTodosQuery(today));
}

/** Optimistic to-do change on every opened to-do list; rolls back on error. */
function useOptimisticTodos<V>(
  write: (variables: V) => void,
  apply: (variables: V, todos: Todo[], end: number) => Todo[],
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: habitsMutations.todos,
    mutationFn: async (variables: V) => write(variables),
    onMutate: async (variables) => {
      await queryClient.cancelQueries({ queryKey: allTodoKeys });
      const previous = queryClient.getQueriesData<Todo[]>({ queryKey: allTodoKeys });
      const end = cachedNextPosition(queryClient);
      queryClient.setQueriesData<Todo[]>({ queryKey: allTodoKeys }, (old) =>
        old ? apply(variables, old, end) : old,
      );
      return { previous };
    },
    onError: (_error, _variables, context) => {
      for (const [key, data] of context?.previous ?? [])
        rollback(queryClient, key, habitsMutations.todos, data);
    },
    onSettled: () => settle(queryClient, habitsMutations.todos, allTodoKeys),
  });
}

/** `id` is made before saving (`newHabitId`), so the optimistic row and the stored one match. */
export type NewTodo = { id: string; title: string; date: string; timeOfDay: TimeOfDay };

/** Adds a to-do at the end of its day. Rejects a blank title. */
export function useAddTodo() {
  return useOptimisticTodos<NewTodo>(
    ({ id, title, date, timeOfDay }) => {
      const text = title.trim();
      if (!text) throw new Error('A to-do needs a title.');
      getDb().transaction((tx) => {
        tx.insert(habitsTodos)
          .values({
            id,
            title: text,
            date,
            timeOfDay,
            position: nextPosition(tx),
            createdAt: toIsoDate(new Date()),
          })
          .run();
      });
    },
    (variables, todos, end) => [
      ...todos,
      {
        id: variables.id,
        title: variables.title.trim(),
        date: variables.date,
        timeOfDay: variables.timeOfDay,
        done: false,
        doneAt: null,
        position: end,
        createdAt: toIsoDate(new Date()),
      },
    ],
  );
}

export function useToggleTodo() {
  return useOptimisticTodos<{ id: string; done: boolean }>(
    ({ id, done }) => {
      getDb()
        .update(habitsTodos)
        .set({ done, doneAt: done ? new Date().toISOString() : null })
        .where(eq(habitsTodos.id, id))
        .run();
    },
    ({ id, done }, todos) => setTodoDone(todos, id, done, new Date().toISOString()),
  );
}

export function useDeleteTodo() {
  return useOptimisticTodos<string>(
    (id) => {
      getDb().delete(habitsTodos).where(eq(habitsTodos.id, id)).run();
    },
    (id, todos) => removeTodo(todos, id),
  );
}

/** One to-do to move to another day, or several together (they keep their order). */
export type TodoMove = { id: string; date: string } | { ids: readonly string[]; date: string };

const movedIds = (move: TodoMove) => ('ids' in move ? [...move.ids] : [move.id]);

export function useMoveTodo() {
  return useOptimisticTodos<TodoMove>(
    (move) => {
      getDb()
        .update(habitsTodos)
        .set({ date: move.date })
        .where(inArray(habitsTodos.id, movedIds(move)))
        .run();
    },
    (move, todos) => moveTodosTo(todos, movedIds(move), move.date),
  );
}

/** Puts to-dos back exactly as they were before a change: Undo of a delete, a move or a tick. */
export function useRestoreTodos() {
  return useOptimisticTodos<readonly Todo[]>(
    (todos) => {
      getDb().transaction((tx) => {
        for (const { id, title, date, timeOfDay, done, doneAt, position, createdAt } of todos) {
          const values = { title, date, timeOfDay, done, doneAt, position, createdAt };
          tx.insert(habitsTodos)
            .values({ id, ...values })
            .onConflictDoUpdate({ target: habitsTodos.id, set: values })
            .run();
        }
      });
    },
    (rows, todos) => putTodos(todos, rows),
  );
}

/** Renames a to-do and/or puts it in another part of the day or on another day. Rejects a blank title. */
export function useUpdateTodo() {
  return useOptimisticTodos<{ id: string; title: string; timeOfDay: TimeOfDay; date?: string }>(
    ({ id, title, timeOfDay, date }) => {
      const text = title.trim();
      if (!text) throw new Error('A to-do needs a title.');
      getDb()
        .update(habitsTodos)
        .set({ title: text, timeOfDay, ...(date ? { date } : {}) })
        .where(eq(habitsTodos.id, id))
        .run();
    },
    ({ id, ...edit }, todos) => editTodo(todos, id, edit),
  );
}
