import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query';
import { and, gte, lte } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';

import { type CompletionChange, useSetCompletion } from './completion-writes';
import { habitsKeys } from './keys';
import { habitsCompletions } from './schema';
import { type Month, monthRange } from '../domain/month';
import type { Completion } from '../domain/streak';

/** The days habits were done within one month. */
export const monthCompletionsQuery = ({ year, month }: Month) =>
  queryOptions({
    queryKey: habitsKeys.completionsMonth(year, month),
    queryFn: async (): Promise<Completion[]> => {
      const { from, to } = monthRange({ year, month });
      return getDb()
        .select()
        .from(habitsCompletions)
        .where(and(gte(habitsCompletions.date, from), lte(habitsCompletions.date, to)))
        .all();
    },
  });

export function useMonthCompletions(month: Month) {
  // The month before stays until the new one has loaded: no spinner between months.
  return useQuery({ ...monthCompletionsQuery(month), placeholderData: keepPreviousData });
}

export type MonthCompletionChange = CompletionChange;

/** Marks a habit done or not done on a day of the shown month: the same write as on Home. */
export const useSetMonthCompletion = useSetCompletion;
