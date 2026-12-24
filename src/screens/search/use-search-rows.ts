import { queryOptions, useQueries, useQueryClient } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { useEffect } from 'react';

import type { HiveModule } from '@/modules/registry';

export type SearchApp = HiveModule & { searchRows: NonNullable<HiveModule['searchRows']> };

const searchKey = ['app-search'] as const;

const searchRowsQuery = (app: SearchApp) =>
  queryOptions({
    queryKey: [...searchKey, app.id],
    queryFn: async () => app.searchRows(),
    // Dropped once nobody shows it: it repeats private data.
    staleTime: 0,
    gcTime: 0,
  });

/**
 * What each of `apps` offers to be found. Read again when the screen is back in front, because a
 * result may have been edited or deleted, and after every save: typed words write from here too.
 */
export function useSearchRows(apps: readonly SearchApp[]) {
  const enabled = useIsFocused();
  const queryClient = useQueryClient();
  useEffect(
    () =>
      queryClient.getMutationCache().subscribe((event) => {
        if (event.type === 'updated' && event.action.type === 'success') {
          void queryClient.invalidateQueries({ queryKey: searchKey });
        }
      }),
    [queryClient],
  );
  return useQueries({ queries: apps.map((app) => ({ ...searchRowsQuery(app), enabled })) });
}
