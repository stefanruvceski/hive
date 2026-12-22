import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { and, asc, eq, gt, gte, isNotNull, isNull, lt, max } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { rollback } from '@/lib/optimistic';
import { toIsoDate } from '@/utils/format-date';

import { habitsKeys, habitsMutations, settle } from './keys';
import { habitsCompletions, habitsHabits, habitsTodos } from './schema';
import { type Goal, isCompletionDone, isMeasurable } from '../domain/goal';
import { type NewHabit, newHabitId, normalizeName } from '../domain/habits';
import { endPosition } from '../domain/order';
import { type Schedule, formatDays } from '../domain/schedule';
import type { Completion } from '../domain/streak';

export { useSetAmount, useSetCompletion, useSetSkipped } from './completion-writes';
export type { CompletionChange } from './completion-writes';
export { habitsKeys };

export type Habit = typeof habitsHabits.$inferSelect;

/** The columns a habit's schedule is stored in; none means daily. */
function scheduleColumns(schedule?: Schedule) {
  return {
    scheduleType: schedule?.type ?? ('daily' as const),
    scheduleDays: schedule?.type === 'weekdays' ? formatDays(schedule.days) : null,
    scheduleTimes: schedule?.type === 'weekly' ? schedule.times : null,
  };
}

/** The columns a measurable habit's goal is stored in; none means a plain yes/no habit. */
function goalColumns(goal?: Goal) {
  return {
    unit: goal?.unit.trim() || null,
    target: goal?.target ?? null,
    aggregation: goal?.aggregation ?? ('sum' as const),
  };
}

/**
 * The position after everything on the list: habits and to-dos share one sequence (they are
 * dragged among each other), so the end is the highest position in either table.
 */
export function nextPosition(db: Pick<ReturnType<typeof getDb>, 'select'>): number {
  const habit = db
    .select({ position: max(habitsHabits.position) })
    .from(habitsHabits)
    .get();
  const todo = db
    .select({ position: max(habitsTodos.position) })
    .from(habitsTodos)
    .get();
  return Math.max(habit?.position ?? -1, todo?.position ?? -1) + 1;
}

/** The same end of the list worked out from the caches, so an optimistic row does not jump. */
export function cachedNextPosition(queryClient: QueryClient): number {
  const rows = [
    ...(queryClient.getQueryData<Habit[]>(habitsKeys.lists()) ?? []),
    ...(queryClient.getQueryData<Habit[]>(habitsKeys.archived()) ?? []),
    ...queryClient
      .getQueriesData<{ position: number }[]>({ queryKey: habitsKeys.todos() })
      .flatMap(([, todos]) => todos ?? []),
  ];
  return endPosition(rows);
}

/** Every active (not archived) habit, in list order. */
export const habitsListQuery = () =>
  queryOptions({
    queryKey: habitsKeys.lists(),
    queryFn: async (): Promise<Habit[]> =>
      getDb()
        .select()
        .from(habitsHabits)
        .where(isNull(habitsHabits.archivedAt))
        .orderBy(asc(habitsHabits.position))
        .all(),
  });

/** Archived habits, in list order. */
export const archivedHabitsQuery = () =>
  queryOptions({
    queryKey: habitsKeys.archived(),
    queryFn: async (): Promise<Habit[]> =>
      getDb()
        .select()
        .from(habitsHabits)
        .where(isNotNull(habitsHabits.archivedAt))
        .orderBy(asc(habitsHabits.position))
        .all(),
  });

export function useArchivedHabits() {
  return useQuery(archivedHabitsQuery());
}

export function useHabits() {
  return useQuery(habitsListQuery());
}

/** Adds a habit at the end of the list. Submit-and-close: the form shows `isPending`/`isError`. */
export function useCreateHabit() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: NewHabit) => {
      const name = normalizeName(input.name);
      if (!name) throw new Error('A habit needs a name.');
      getDb().transaction((tx) => {
        tx.insert(habitsHabits)
          .values({
            id: newHabitId(),
            name,
            emoji: input.emoji,
            timeOfDay: input.timeOfDay,
            color: input.color ?? null,
            ...scheduleColumns(input.schedule),
            ...goalColumns(input.goal),
            quit: input.quit ?? false,
            reminderTime: input.reminderTime ?? null,
            position: nextPosition(tx),
            createdAt: toIsoDate(new Date()),
          })
          .run();
      });
    },
    // Every Habits query: an opened year or month lists the new habit too.
    onSettled: () => queryClient.invalidateQueries({ queryKey: habitsKeys.all }),
  });
}

/** What each habit was given on every day, or from a day on (`since`) for what only looks at now. */
export const habitsCompletionsQuery = (since?: string) =>
  queryOptions({
    queryKey: since ? habitsKeys.completionsSince(since) : habitsKeys.completions(),
    queryFn: async (): Promise<Completion[]> =>
      getDb()
        .select()
        .from(habitsCompletions)
        .where(since ? gte(habitsCompletions.date, since) : undefined)
        .all(),
  });

export function useCompletions(since?: string) {
  return useQuery(habitsCompletionsQuery(since));
}

export type HabitEdit = NewHabit & { id: string };

type Transaction = Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0];

/**
 * Before a goal changes, days logged without a stored outcome (from before outcomes were stored)
 * get the one the old goal gave them: what the user sees in the past must not change. Today is
 * still going on, so it is judged by the new goal.
 */
function keepOutcomes(
  tx: Transaction,
  before: Habit,
  after: Pick<Habit, 'target' | 'quit' | 'unit'>,
) {
  const target = before.target ?? 0;
  const undecided = and(
    eq(habitsCompletions.habitId, before.id),
    isNull(habitsCompletions.done),
    eq(habitsCompletions.skipped, false),
  );
  if (isMeasurable(before)) {
    tx.update(habitsCompletions)
      .set({ done: false })
      .where(
        and(
          undecided,
          before.quit ? gt(habitsCompletions.amount, target) : lt(habitsCompletions.amount, target),
        ),
      )
      .run();
  }
  tx.update(habitsCompletions).set({ done: true }).where(undecided).run();

  const today = and(
    eq(habitsCompletions.habitId, before.id),
    eq(habitsCompletions.date, toIsoDate(new Date())),
    isNotNull(habitsCompletions.amount),
    eq(habitsCompletions.skipped, false),
  );
  const row = tx.select().from(habitsCompletions).where(today).get();
  if (row) {
    const done = isCompletionDone(after, { ...row, done: null });
    tx.update(habitsCompletions).set({ done }).where(today).run();
  }
}

/** Saves the edit form. A habit that changes part of the day goes to the end of the new part. */
export function useUpdateHabit() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: HabitEdit) => {
      const name = normalizeName(input.name);
      if (!name) throw new Error('A habit needs a name.');
      getDb().transaction((tx) => {
        const current = tx.select().from(habitsHabits).where(eq(habitsHabits.id, input.id)).get();
        if (!current) throw new Error('Habit not found.');
        const goal = { ...goalColumns(input.goal), quit: input.quit ?? false };
        if (goal.target !== current.target || goal.quit !== current.quit) {
          keepOutcomes(tx, current, goal);
        }
        tx.update(habitsHabits)
          .set({
            name,
            emoji: input.emoji,
            timeOfDay: input.timeOfDay,
            color: input.color ?? null,
            ...scheduleColumns(input.schedule),
            ...goal,
            // Left out = as it was: only the form asks about it.
            reminderTime:
              input.reminderTime === undefined ? current.reminderTime : input.reminderTime,
            ...(current.timeOfDay === input.timeOfDay ? {} : { position: nextPosition(tx) }),
          })
          .where(eq(habitsHabits.id, input.id))
          .run();
      });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: habitsKeys.all }),
  });
}

/** Optimistic list change shared by reorder, archive, restore and delete; rolls back on error. */
function useOptimisticHabits<V>(
  write: (variables: V) => void,
  apply: (
    variables: V,
    lists: { active: Habit[]; archived: Habit[] },
    end: number,
  ) => { active: Habit[]; archived: Habit[] },
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: habitsMutations.lists,
    mutationFn: async (variables: V) => write(variables),
    onMutate: async (variables) => {
      await queryClient.cancelQueries({ queryKey: habitsKeys.all });
      const previous = {
        active: queryClient.getQueryData<Habit[]>(habitsKeys.lists()),
        archived: queryClient.getQueryData<Habit[]>(habitsKeys.archived()),
      };
      const next = apply(
        variables,
        { active: previous.active ?? [], archived: previous.archived ?? [] },
        cachedNextPosition(queryClient),
      );
      if (previous.active) queryClient.setQueryData(habitsKeys.lists(), next.active);
      if (previous.archived) queryClient.setQueryData(habitsKeys.archived(), next.archived);
      return { previous };
    },
    onError: (_error, _variables, context) => {
      const { active, archived } = context?.previous ?? {};
      rollback(queryClient, habitsKeys.lists(), habitsMutations.lists, active);
      rollback(queryClient, habitsKeys.archived(), habitsMutations.lists, archived);
    },
    onSettled: () => settle(queryClient, habitsMutations.lists, habitsKeys.all),
  });
}

const byPosition = (a: Habit, b: Habit) => a.position - b.position;

/** Archives a habit: it leaves the list, streaks and Today; its completions are kept. */
export function useArchiveHabit() {
  return useOptimisticHabits<string>(
    (id) => {
      getDb()
        .update(habitsHabits)
        .set({ archivedAt: toIsoDate(new Date()) })
        .where(eq(habitsHabits.id, id))
        .run();
    },
    (id, { active, archived }) => {
      const habit = active.find((item) => item.id === id);
      return {
        active: active.filter((item) => item.id !== id),
        archived: habit
          ? [...archived, { ...habit, archivedAt: toIsoDate(new Date()) }].sort(byPosition)
          : archived,
      };
    },
  );
}

/** A habit to restore; with `position` it goes back to where it was (Undo). */
export type HabitRestore = string | { id: string; position: number };

const restoreOf = (restore: HabitRestore) =>
  typeof restore === 'string' ? { id: restore, position: undefined } : restore;

/** Restores an archived habit, to the end of its part of the day unless a position is given. */
export function useRestoreHabit() {
  return useOptimisticHabits<HabitRestore>(
    (restore) => {
      const { id, position } = restoreOf(restore);
      getDb().transaction((tx) => {
        tx.update(habitsHabits)
          .set({ archivedAt: null, position: position ?? nextPosition(tx) })
          .where(eq(habitsHabits.id, id))
          .run();
      });
    },
    (restore, { active, archived }, end) => {
      const { id, position } = restoreOf(restore);
      const habit = archived.find((item) => item.id === id);
      return {
        active: habit
          ? [...active, { ...habit, archivedAt: null, position: position ?? end }].sort(byPosition)
          : active,
        archived: archived.filter((item) => item.id !== id),
      };
    },
  );
}

/** Deletes an archived habit and its completions in one transaction. */
export function useDeleteHabit() {
  return useOptimisticHabits<string>(
    (id) => {
      getDb().transaction((tx) => {
        tx.delete(habitsCompletions).where(eq(habitsCompletions.habitId, id)).run();
        tx.delete(habitsHabits).where(eq(habitsHabits.id, id)).run();
      });
    },
    (id, { active, archived }) => ({
      active,
      archived: archived.filter((item) => item.id !== id),
    }),
  );
}
