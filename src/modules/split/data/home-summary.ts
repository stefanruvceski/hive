import type { HomeSummaryResult } from '@/utils/home-summary';

import { useSplitTotals } from './queries';
import { splitHomeSummary } from '../domain/home-summary';

/** Split's widget on Home's Today section: what I'm owed and owe. Data first, like the screens. */
export function useSplitHomeSummary(): HomeSummaryResult {
  const query = useSplitTotals();
  if (query.data) {
    const { totals, groups } = query.data;
    return { status: 'success', summary: splitHomeSummary(totals, groups) };
  }
  return query.isError ? { status: 'error' } : { status: 'pending' };
}
