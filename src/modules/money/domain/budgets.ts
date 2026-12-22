// Pure Money logic: monthly budgets per category. Tested in budgets.test.ts.

import { type EntryLike, type ItemLike, spendingByCategory } from './entries';
import type { View } from './owners';
import type { Space } from '../data/schema';

export type BudgetRow = { categoryId: string; fromMonth: string; limitMinor: number };

/**
 * The limit in force for a category in a month: the latest row starting on or before it. A row of 0
 * means "no budget from here on". Changing a budget never rewrites earlier months.
 */
export function effectiveLimit(
  rows: readonly BudgetRow[],
  categoryId: string,
  month: string,
): number | null {
  let latest: BudgetRow | undefined;
  for (const row of rows) {
    if (row.categoryId !== categoryId || row.fromMonth > month) continue;
    if (!latest || row.fromMonth > latest.fromMonth) latest = row;
  }
  return latest && latest.limitMinor > 0 ? latest.limitMinor : null;
}

export type BudgetState = 'ok' | 'warn' | 'over';

/** `warn` from 80% of the limit, `over` once it is reached. `ratio` can exceed 1. */
export function budgetStatus(spent: number, limit: number): { ratio: number; state: BudgetState } {
  const ratio = limit > 0 ? spent / limit : 0;
  return { ratio, state: ratio >= 1 ? 'over' : ratio >= 0.8 ? 'warn' : 'ok' };
}

type BudgetCategory = { id: string; space: Space; kind: string; archivedAt?: string | null };

/**
 * The spending that counts against budgets in a view. Businesses share one category list and one
 * limit per category, so a business budget is measured over all of them, whichever is open.
 */
export function budgetEntries<T extends EntryLike>(entries: readonly T[], view: View): T[] {
  if (view === 'all') return [...entries];
  const space: Space = view === 'private' ? 'private' : 'business';
  return entries.filter((entry) => entry.space === space);
}

export type BudgetUse<C> = {
  category: C;
  spent: number;
  limit: number;
  ratio: number;
  state: BudgetState;
};

/**
 * The budgets in force in a month with what was spent on each, most used first. `entries` are that
 * month's, of every owner. Archived categories have no budget any more.
 */
export function budgetsInUse<C extends BudgetCategory>(
  entries: readonly EntryLike[],
  items: readonly ItemLike[],
  categories: readonly C[],
  budgets: readonly BudgetRow[],
  view: View,
  month: string,
): BudgetUse<C>[] {
  const spent = spendingByCategory(budgetEntries(entries, view), items);
  return categories
    .flatMap((category): BudgetUse<C>[] => {
      if (category.kind !== 'expense' || category.archivedAt) return [];
      if (view !== 'all' && category.space !== (view === 'private' ? 'private' : 'business'))
        return [];
      const limit = effectiveLimit(budgets, category.id, month);
      if (limit === null) return [];
      const used = spent.get(category.id) ?? 0;
      return [{ category, spent: used, limit, ...budgetStatus(used, limit) }];
    })
    .sort((a, b) => b.ratio - a.ratio);
}
