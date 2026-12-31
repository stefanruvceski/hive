import { queryOptions, useQuery } from '@tanstack/react-query';
import { and, count, desc, eq } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import type { HomeSummaryResult } from '@/utils/home-summary';

import { booksKeys } from './keys';
import { booksItems } from './schema';
import { booksHomeSummary, type HomeShelf } from '../domain/home-summary';

/** Two small reads instead of the whole shelf: Home asks at every start. */
const homeShelfQuery = () =>
  queryOptions({
    queryKey: [...booksKeys.items(), 'home'],
    queryFn: async (): Promise<HomeShelf> => {
      const inState = (state: 'reading' | 'to-read') =>
        and(eq(booksItems.kind, 'book'), eq(booksItems.state, state));
      const reading = getDb()
        .select({ title: booksItems.title, author: booksItems.author })
        .from(booksItems)
        .where(inState('reading'))
        .orderBy(desc(booksItems.addedAt))
        .limit(1)
        .get();
      const waiting = getDb()
        .select({ toRead: count() })
        .from(booksItems)
        .where(inState('to-read'))
        .get();
      return { reading: reading ?? null, toRead: waiting?.toRead ?? 0 };
    },
  });

/** Books' widget on Home's Today section. Data first, like the screens. */
export function useBooksHomeSummary(): HomeSummaryResult {
  const query = useQuery(homeShelfQuery());
  if (query.data) return { status: 'success', summary: booksHomeSummary(query.data) };
  return query.isError ? { status: 'error' } : { status: 'pending' };
}
