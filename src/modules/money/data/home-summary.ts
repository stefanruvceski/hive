import { useToday } from '@/hooks/use-today';
import type { HomeSummaryResult } from '@/utils/home-summary';

import { useBudgets } from './budget-queries';
import { useBusinesses } from './business-queries';
import { useActiveView, useCategories, useEntries, useItems } from './queries';
import { monthBounds, monthOf } from '../domain/dates';
import { moneyHomeSummary } from '../domain/home-summary';
import { resolveView } from '../domain/owners';

/**
 * Money's widget on Home's Today section: this month's balance and spending in the open view.
 * Data first: once the data is in it keeps showing it, even if a background refetch fails.
 */
export function useMoneyHomeSummary(): HomeSummaryResult {
  const today = useToday();
  // Only the month it shows: Home must not wait for years of history.
  const month = monthBounds(monthOf(today));
  const entries = useEntries(month);
  const saved = useActiveView();
  const businesses = useBusinesses();
  const items = useItems(month);
  const categories = useCategories();
  const budgets = useBudgets();

  const queries = [entries, saved, businesses, items, categories, budgets];
  if (
    entries.data &&
    saved.data !== undefined &&
    businesses.data &&
    items.data &&
    categories.data &&
    budgets.data
  ) {
    const view = resolveView(saved.data, businesses.data);
    return {
      status: 'success',
      summary: moneyHomeSummary(
        entries.data,
        items.data,
        categories.data,
        budgets.data,
        businesses.data,
        view,
        today,
      ),
    };
  }
  if (queries.some((query) => query.isError)) return { status: 'error' };
  return { status: 'pending' };
}
