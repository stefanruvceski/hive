import { queryOptions, useQueries } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';

import type { HiveModule } from '@/modules/registry';

export type WeekApp = HiveModule & { weekReport: NonNullable<HiveModule['weekReport']> };

const weekReportQuery = (app: WeekApp, monday: string, today: string) =>
  queryOptions({
    queryKey: ['week-report', app.id, monday, today],
    queryFn: async () => app.weekReport(monday, today),
    // Dropped once nobody shows it: it repeats private data.
    staleTime: 0,
    gcTime: 0,
  });

/** What each of `apps` says about the week that starts on `monday`; read again on every visit. */
export function useWeekReports(apps: readonly WeekApp[], monday: string, today: string) {
  const enabled = useIsFocused();
  return useQueries({
    queries: apps.map((app) => ({ ...weekReportQuery(app, monday, today), enabled })),
  });
}
