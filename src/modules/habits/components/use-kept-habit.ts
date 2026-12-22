import { useState } from 'react';

import { type Habit, useHabits } from '../data/queries';

/**
 * A habit from the list, that stays readable while its screen closes: archiving takes it out of the
 * list at once, and "no longer exists" would flash before the screen is gone.
 */
export function useKeptHabit(id: string) {
  const query = useHabits();
  const [kept, setKept] = useState<Habit | null>(null);
  const found = query.data?.find((habit) => habit.id === id);
  return { query, habit: found ?? (kept?.id === id ? kept : undefined), keep: setKept };
}
