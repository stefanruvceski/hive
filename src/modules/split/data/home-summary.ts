import type { HomeSummaryResult } from '@/utils/home-summary';

import { useSplitState } from './queries';
import { splitHomeSummary } from '../domain/home-summary';
import { myTotals } from '../domain/overview';

/** Split's widget on Home's Today section: what I'm owed and owe. Data first, like the screens. */
export function useSplitHomeSummary(): HomeSummaryResult {
  const state = useSplitState();
  const data = state.data;
  if (data) {
    const live = data.groups.filter((g) => !g.archivedAt);
    const totals = data.me ? myTotals(live, data.expenses, data.payments, data.me.id) : null;
    return { status: 'success', summary: splitHomeSummary(totals, live.length) };
  }
  return state.isError ? { status: 'error' } : { status: 'pending' };
}
