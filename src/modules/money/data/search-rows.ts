import { and, eq, isNull, ne, or } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { formatExact, minorToText } from '@/utils/amount';
import { searchableText, type SearchRow } from '@/utils/app-search';

import { moneyCategories, moneyEntries } from './schema';

/**
 * Entries for the search across apps. Lines of scanned receipts are left out (Wallet finds the
 * receipt itself), and a payout, stored as two halves, counts once.
 */
export function moneySearchRows(): SearchRow[] {
  return getDb()
    .select({
      id: moneyEntries.id,
      kind: moneyEntries.kind,
      amountMinor: moneyEntries.amountMinor,
      currency: moneyEntries.currency,
      date: moneyEntries.date,
      note: moneyEntries.note,
      category: moneyCategories.name,
    })
    .from(moneyEntries)
    .leftJoin(moneyCategories, eq(moneyEntries.categoryId, moneyCategories.id))
    .where(
      and(
        isNull(moneyEntries.source),
        or(ne(moneyEntries.kind, 'payout'), eq(moneyEntries.space, 'private')),
      ),
    )
    .all()
    .map((entry): SearchRow => {
      const amount = formatExact(entry.amountMinor, entry.currency);
      return {
        id: entry.id,
        title: entry.note || entry.category || kindNames[entry.kind],
        detail: entry.kind === 'income' ? `+${amount}` : amount,
        date: entry.date,
        href: { pathname: '/money/entry', params: { id: entry.id } },
        text: searchableText([
          entry.note,
          entry.category,
          kindNames[entry.kind],
          minorToText(Math.abs(entry.amountMinor)),
          // Without the minus sign, which nobody types.
          entry.amountMinor < 0 ? formatExact(-entry.amountMinor, entry.currency) : amount,
        ]),
      };
    });
}

const kindNames = { expense: 'Expense', income: 'Income', payout: 'Payout' } as const;
