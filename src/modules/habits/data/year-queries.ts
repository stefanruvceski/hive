import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query';
import { and, asc, eq, exists, gte, isNull, lte, or } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';

import { habitsKeys } from './keys';
import { habitsCompletions, habitsHabits } from './schema';
import type { Completion } from '../domain/streak';
import type { YearHabit } from '../domain/year';

export type YearData = { habits: YearHabit[]; completions: Completion[] };

/**
 * The habits of one calendar year and every day they were done up to its end: the years before are
 * needed for a streak that was running on 1 January. An archived habit is part of the years it was
 * done in. Read-only.
 */
export const habitsYearQuery = (year: number) =>
  queryOptions({
    // Under `habitsKeys.completions()`, so marking a habit done refreshes a year that was opened.
    queryKey: habitsKeys.completionsYear(year),
    queryFn: async (): Promise<YearData> => {
      const db = getDb();
      const until = lte(habitsCompletions.date, `${year}-12-31`);
      const doneThatYear = db
        .select({ date: habitsCompletions.date })
        .from(habitsCompletions)
        .where(
          and(
            eq(habitsCompletions.habitId, habitsHabits.id),
            gte(habitsCompletions.date, `${year}-01-01`),
            until,
          ),
        );
      return {
        habits: db
          .select({
            id: habitsHabits.id,
            name: habitsHabits.name,
            color: habitsHabits.color,
            scheduleType: habitsHabits.scheduleType,
            scheduleDays: habitsHabits.scheduleDays,
            scheduleTimes: habitsHabits.scheduleTimes,
            target: habitsHabits.target,
            unit: habitsHabits.unit,
            quit: habitsHabits.quit,
            createdAt: habitsHabits.createdAt,
            archivedAt: habitsHabits.archivedAt,
          })
          .from(habitsHabits)
          .where(or(isNull(habitsHabits.archivedAt), exists(doneThatYear)))
          .orderBy(asc(habitsHabits.position))
          .all(),
        completions: db.select().from(habitsCompletions).where(until).all(),
      };
    },
  });

export function useYear(year: number) {
  return useQuery({ ...habitsYearQuery(year), placeholderData: keepPreviousData });
}
