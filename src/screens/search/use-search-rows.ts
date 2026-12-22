import { queryOptions, useQueries } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';

import type { HiveModule } from '@/modules/registry';

export type SearchApp = HiveModule & { searchRows: NonNullable<HiveModule['searchRows']> };

const searchRowsQuery = (app: SearchApp) =>
  queryOptions({
    queryKey: ['app-search', app.id],
    queryFn: async () => app.searchRows(),
    // Dropped once nobody shows it: it repeats private data.
    staleTime: 0,
    gcTime: 0,
  });

/**
 * What each of `apps` offers to be found. Read again when the screen is back in front, because a
 * result may have been edited or deleted.
 */
export function useSearchRows(apps: readonly SearchApp[]) {
  const enabled = useIsFocused();
  return useQueries({ queries: apps.map((app) => ({ ...searchRowsQuery(app), enabled })) });
}
