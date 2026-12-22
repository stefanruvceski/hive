import { useToday } from '@/hooks/use-today';
import type { HomeSummaryResult } from '@/utils/home-summary';

import { useCompletions, useHabits } from './queries';
import { useTodos } from './todo-queries';
import { weekStart } from '../domain/schedule';
import { habitsHomeSummary } from '../domain/today';

/**
 * Habits' widget on Home's Today section (#33): how many habits and to-dos are done today and which
 * are left. It reads this week only (weekly habits count it), not years of completions. Data first:
 * once the queries have data it keeps showing them, even if a background refetch fails (07 §1).
 */
export function useHabitsHomeSummary(): HomeSummaryResult {
  const habits = useHabits();
  const today = useToday();
  const completions = useCompletions(weekStart(today));
  const todos = useTodos(today);

  // Without the to-dos the count would be wrong, not just short.
  if (habits.data && completions.data && todos.data) {
    return {
      status: 'success',
      summary: habitsHomeSummary(habits.data, completions.data, today, todos.data),
    };
  }
  if (habits.isError || completions.isError || todos.isError) return { status: 'error' };
  return { status: 'pending' };
}
