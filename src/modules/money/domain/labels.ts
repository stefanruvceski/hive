// Pure Money logic: how an entry is named and its amount written, the same on every screen.
// Tested in labels.test.ts.

import { formatExact } from '@/utils/amount';

import type { EntryKind, Space } from '../data/schema';

export type Labels = {
  /** Category id → "🛒 Food". */
  categories: ReadonlyMap<string, string>;
  /** Business id → name. */
  businesses: ReadonlyMap<string, string>;
  /** Entries split over items, which carry the categories. */
  split: ReadonlySet<string>;
};

type Named = {
  id: string;
  kind: EntryKind;
  space: Space;
  businessId: string | null;
  categoryId: string | null;
};

export const ownerName = (
  entry: Pick<Named, 'space' | 'businessId'>,
  labels: Pick<Labels, 'businesses'>,
): string =>
  entry.space === 'private'
    ? 'Private'
    : (labels.businesses.get(entry.businessId ?? '') ?? 'Business');

/** The category, the payout's way, or what stands in for a category. */
export function entryTitle(entry: Named, labels: Labels): string {
  if (entry.kind === 'payout') {
    return `Payout ${labels.businesses.get(entry.businessId ?? '') ?? 'Business'} → Private`;
  }
  const category = labels.categories.get(entry.categoryId ?? '');
  return category ?? (labels.split.has(entry.id) ? 'Several categories' : 'No category');
}

/**
 * The amount with its sign as money in or out of the owner's pocket: a payout leaves the business
 * and arrives in Private, a refund (a negative expense) comes back.
 */
export function entryAmount(entry: {
  kind: EntryKind;
  space: Space;
  amountMinor: number;
  currency: string;
}): { text: string; moneyIn: boolean } {
  const outflow =
    entry.kind === 'expense' || (entry.kind === 'payout' && entry.space === 'business');
  const moneyIn = outflow ? entry.amountMinor < 0 : entry.amountMinor >= 0;
  const amount = formatExact(Math.abs(entry.amountMinor), entry.currency);
  return { text: `${moneyIn ? '+' : '−'}${amount}`, moneyIn };
}
