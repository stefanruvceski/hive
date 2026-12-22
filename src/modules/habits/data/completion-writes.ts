import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { and, eq } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { rollback } from '@/lib/optimistic';

import { habitsKeys, habitsMutations, settle } from './keys';
import type { Habit } from './queries';
import { habitsCompletions, habitsHabits } from './schema';
import {
  type AmountChange,
  isCompletionDone,
  setAmount,
  setSkipped,
  type SkipChange,
} from '../domain/goal';
import { type Completion, setCompletion } from '../domain/streak';

/**
 * The part of a change a completions query holds: a month only takes the days of that month, so a
 * day logged elsewhere never lands in a list it is not from.
 */
function isInScope(key: QueryKey, date: string): boolean {
  const [, , scope, first, second] = key;
  if (scope === 'since') return date >= String(first);
  if (scope === 'month') {
    return date.startsWith(`${String(first)}-${String(second).padStart(2, '0')}-`);
  }
  return true;
}

/**
 * One optimistic write to the completions, shared by every screen that logs a day: each opened list
 * of them (Home, a month) changes at once, and rolls back if the write fails.
 */
function useCompletionWrite<V extends { habitId: string }>(
  write: (change: V) => void,
  datesOf: (change: V) => readonly string[],
  apply: (rows: Completion[], change: V, habit: Habit | undefined) => Completion[],
) {
  const queryClient = useQueryClient();
  const queryKey = habitsKeys.completions();
  return useMutation({
    mutationKey: habitsMutations.completions,
    mutationFn: async (change: V) => write(change),
    onMutate: async (change) => {
      await queryClient.cancelQueries({ queryKey });
      const habit = queryClient
        .getQueryData<Habit[]>(habitsKeys.lists())
        ?.find((item) => item.id === change.habitId);
      const previous: [QueryKey, Completion[]][] = [];
      for (const [key, data] of queryClient.getQueriesData({ queryKey })) {
        // The year keeps an object under the same prefix; the refresh after the write covers it.
        if (!Array.isArray(data)) continue;
        if (!datesOf(change).some((date) => isInScope(key, date))) continue;
        const rows = data as Completion[];
        previous.push([key, rows]);
        const before = new Set(rows);
        const next = apply(rows, change, habit)
          .filter((row) => isInScope(key, row.date))
          // As the database will return them, so the refresh finds nothing new to draw.
          .map((row) =>
            before.has(row) ? row : { amount: null, done: null, skipped: false, ...row },
          );
        queryClient.setQueryData(key, next);
      }
      return { previous };
    },
    onError: (_error, _change, context) => {
      for (const [key, rows] of context?.previous ?? []) {
        rollback(queryClient, key, habitsMutations.completions, rows);
      }
    },
    onSettled: () => settle(queryClient, habitsMutations.completions, queryKey),
  });
}

const rowOf = (habitId: string, date: string) =>
  and(eq(habitsCompletions.habitId, habitId), eq(habitsCompletions.date, date));

export type CompletionChange = { habitId: string; date: string; done: boolean };

/** Marks a habit done or not done on a day (the caller passes the day it shows). */
export function useSetCompletion() {
  return useCompletionWrite<CompletionChange>(
    ({ habitId, date, done }) => {
      if (!done) {
        getDb().delete(habitsCompletions).where(rowOf(habitId, date)).run();
        return;
      }
      getDb()
        .insert(habitsCompletions)
        .values({ habitId, date, done: true })
        .onConflictDoUpdate({
          target: [habitsCompletions.habitId, habitsCompletions.date],
          set: { done: true, skipped: false },
        })
        .run();
    },
    ({ date }) => [date],
    (rows, change) => {
      const amount = rows.find(
        (row) => row.habitId === change.habitId && row.date === change.date,
      )?.amount;
      return setCompletion(rows, change).map((row) =>
        row.habitId === change.habitId && row.date === change.date
          ? { ...row, amount: amount ?? null, done: true }
          : row,
      );
    },
  );
}

/**
 * Logs how much of a measurable habit was done on a day; `null` clears it. Whether that met the
 * goal is stored with it, so a goal changed later leaves the day as it was.
 */
export function useSetAmount() {
  return useCompletionWrite<AmountChange>(
    ({ habitId, date, amount }) => {
      if (amount === null) {
        getDb().delete(habitsCompletions).where(rowOf(habitId, date)).run();
        return;
      }
      getDb().transaction((tx) => {
        const habit = tx.select().from(habitsHabits).where(eq(habitsHabits.id, habitId)).get();
        const values = {
          amount,
          done: isCompletionDone(habit ?? {}, { habitId, date, amount }),
          skipped: false,
        };
        tx.insert(habitsCompletions)
          .values({ habitId, date, ...values })
          .onConflictDoUpdate({
            target: [habitsCompletions.habitId, habitsCompletions.date],
            set: values,
          })
          .run();
      });
    },
    ({ date }) => [date],
    (rows, change, habit) =>
      setAmount(rows, change).map((row) =>
        habit && row.habitId === change.habitId && row.date === change.date
          ? { ...row, done: isCompletionDone(habit, row) }
          : row,
      ),
  );
}

/** Skips days of a habit (ill, travelling) or takes that back; what was logged is kept. */
export function useSetSkipped() {
  return useCompletionWrite<SkipChange>(
    (change) => {
      getDb().transaction((tx) => {
        const { habitId, dates } = change;
        const habit = tx.select().from(habitsHabits).where(eq(habitsHabits.id, habitId)).get();
        if (!habit) throw new Error('Habit not found.');
        for (const date of dates) {
          const row = tx.select().from(habitsCompletions).where(rowOf(habitId, date)).get();
          const [next] = setSkipped(row ? [row] : [], { ...change, dates: [date] }, habit);
          if (next === row) continue;
          if (!next) {
            tx.delete(habitsCompletions).where(rowOf(habitId, date)).run();
            continue;
          }
          const values = {
            amount: next.amount ?? null,
            done: next.done ?? null,
            skipped: next.skipped,
          };
          tx.insert(habitsCompletions)
            .values({ habitId, date, ...values })
            .onConflictDoUpdate({
              target: [habitsCompletions.habitId, habitsCompletions.date],
              set: values,
            })
            .run();
        }
      });
    },
    ({ dates }) => dates,
    (rows, change, habit) => setSkipped(rows, change, habit),
  );
}
