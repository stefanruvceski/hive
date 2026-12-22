import type { QueryClient } from '@tanstack/react-query';

// Hierarchical key factory — every key for this module comes from here (07 §1).
export const habitsKeys = {
  all: ['habits'] as const,
  lists: () => [...habitsKeys.all, 'list'] as const,
  archived: () => [...habitsKeys.all, 'archived'] as const,
  /** The prefix of every query over completions: all of them, a week, a month, a habit, a year. */
  completions: () => [...habitsKeys.all, 'completions'] as const,
  completionsSince: (from: string) => [...habitsKeys.completions(), 'since', from] as const,
  completionsMonth: (year: number, month: number) =>
    [...habitsKeys.completions(), 'month', year, month] as const,
  completionsYear: (year: number) => [...habitsKeys.completions(), 'year', year] as const,
  /** The prefix of every day's to-dos. */
  todos: () => [...habitsKeys.all, 'todos'] as const,
};

/** Which writes run at the same time and touch the same rows: `rollback` and `settle` count them. */
export const habitsMutations = {
  completions: ['habits', 'write-completions'] as const,
  todos: ['habits', 'write-todos'] as const,
  lists: ['habits', 'write-lists'] as const,
};

/**
 * Refreshes queries after a write, once the last write of its kind has settled: a refresh in
 * between would briefly show the state from before the writes still running.
 */
export function settle(
  queryClient: QueryClient,
  mutationKey: readonly string[],
  queryKey: readonly unknown[],
) {
  // The settling write itself still counts as running here.
  if (queryClient.isMutating({ mutationKey }) > 1) return;
  return queryClient.invalidateQueries({ queryKey });
}
