// What Money shows in Home's Today section: the balance and spending of the month. Tested in home-summary.test.ts.

import { formatWhole } from '@/utils/amount';
import type { HomeSummary } from '@/utils/home-summary';

import { type BudgetRow, budgetsInUse } from './budgets';
import { monthOf } from './dates';
import { type EntryLike, type ItemLike, totalsOf } from './entries';
import { type Business, inView, type Owned, type View } from './owners';

type SummaryEntry = EntryLike & Owned;
type SummaryCategory = {
  id: string;
  space: 'private' | 'business';
  kind: string;
  archivedAt?: string | null;
};

/**
 * The month's balance as the headline (the currency is a footnote), what was spent under it, and a
 * ring: how much of the month's budgets is used, or, with no budgets, how much of the money that
 * came in was spent (a payout from a business is money in for Private). A prompt when nothing is in yet.
 */
export function moneyHomeSummary(
  entries: readonly SummaryEntry[],
  items: readonly ItemLike[],
  categories: readonly SummaryCategory[],
  budgets: readonly BudgetRow[],
  businesses: readonly Pick<Business, 'id' | 'name'>[],
  view: View,
  today: string,
): HomeSummary {
  const month = monthOf(today);
  const ofMonth = entries.filter((entry) => monthOf(entry.date) === month);
  const mine = ofMonth.filter((entry) => inView(entry, view));
  const viewName =
    view === 'all'
      ? 'All'
      : view === 'private'
        ? 'Private'
        : (businesses.find((business) => business.id === view)?.name ?? 'Business');
  if (mine.length === 0) {
    return {
      kind: 'message',
      caption: viewName,
      headline: 'Nothing this month',
      body: 'Tap to add an entry',
      label: 'no entries this month',
    };
  }
  const totals = totalsOf(mine);
  const headline = formatWhole(totals.balance);
  const body = `${formatWhole(totals.expense)} spent`;

  const inUse = budgetsInUse(ofMonth, items, categories, budgets, view, month);
  const limit = inUse.reduce((sum, budget) => sum + budget.limit, 0);
  const used = inUse.reduce((sum, budget) => sum + budget.spent, 0);
  const moneyIn = totals.income + Math.max(totals.payout, 0);
  const ring =
    limit > 0
      ? { share: Math.max(used, 0) / limit, what: 'of budget used' }
      : moneyIn > 0
        ? { share: Math.max(totals.expense, 0) / moneyIn, what: 'of money in spent' }
        : null;
  const percent = ring ? `${Math.round(ring.share * 100)}%` : null;

  return {
    kind: 'message',
    caption: viewName,
    headline,
    body,
    footnote: 'RSD',
    ring: ring && percent ? { share: ring.share, text: percent } : undefined,
    label: `Left this month, ${viewName}: ${headline} RSD, ${body}${ring ? `, ${percent} ${ring.what}` : ''}`,
  };
}
