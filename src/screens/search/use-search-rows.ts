import { queryOptions, useQueries, useQueryClient } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { useEffect } from 'react';

import { writeCount } from '@/lib/db/client';
import type { HiveModule } from '@/modules/registry';
import { type SearchFound, type SearchRow, searchRows } from '@/utils/app-search';

export type SearchApp = HiveModule & { searchRows: NonNullable<HiveModule['searchRows']> };

const searchKey = ['app-search'] as const;

type Find = (query: string) => SearchFound;

/** An app's rows, asked with `find`, and how much had been written when they were read. */
type Read = { find: Find; writes: number | null };

/** Looks through `rows` once for each new text; drawing the screen again asks for the same one. */
function finder(rows: readonly SearchRow[]): Find {
  let last: { query: string; found: SearchFound } | null = null;
  return (query) => {
    if (last?.query !== query) last = { query, found: searchRows(rows, query) };
    return last.found;
  };
}

/** Lets a key press or a frame go first: reading years of one app takes a while. */
const nextTurn = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const searchRowsQuery = (app: SearchApp) =>
  queryOptions({
    queryKey: [...searchKey, app.id],
    queryFn: async ({ client, queryKey }): Promise<Read> => {
      await nextTurn();
      const writes = writeCount();
      const before = client.getQueryData<Read>(queryKey);
      // Back from a result that was only looked at: nothing can have changed.
      if (before && writes !== null && before.writes === writes) return before;
      return { find: finder(app.searchRows()), writes };
    },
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
