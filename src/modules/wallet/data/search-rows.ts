import { asc } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { formatPrinted, minorToText } from '@/utils/amount';
import { searchableText, type SearchRow } from '@/utils/app-search';

import { walletCards, walletReceiptItems, walletReceipts } from './schema';
import { receiptDate } from '../domain/receipt-stats';
import { shopTitle } from '../domain/shop-brands';

/** Cards and receipts (by shop, note, total and what was bought), for the search across apps. */
export function walletSearchRows(): SearchRow[] {
  const db = getDb();
  const cards = db.select().from(walletCards).all();
  // Without the printed text, which is most of a receipt's size.
  const receipts = db
    .select({
      id: walletReceipts.id,
      company: walletReceipts.company,
      shop: walletReceipts.shop,
      tin: walletReceipts.tin,
      total: walletReceipts.total,
      time: walletReceipts.time,
      addedAt: walletReceipts.addedAt,
      note: walletReceipts.note,
    })
    .from(walletReceipts)
    .all();
  const items = new Map<string, string[]>();
  for (const { receiptId, name } of db
    .select({ receiptId: walletReceiptItems.receiptId, name: walletReceiptItems.name })
    .from(walletReceiptItems)
    .orderBy(asc(walletReceiptItems.position))
    .all()) {
    const names = items.get(receiptId);
    if (names) names.push(name);
    else items.set(receiptId, [name]);
  }
  return [
    ...cards.map((card): SearchRow => ({
      id: card.id,
      title: card.name,
      detail: 'Card',
      date: '',
      href: { pathname: '/wallet/card/[id]', params: { id: card.id } },
      text: searchableText([card.name, card.number, card.note]),
    })),
    ...receipts.map((receipt): SearchRow => {
      const title = shopTitle(receipt);
      return {
        id: receipt.id,
        title,
        detail: receipt.total === null ? 'Receipt' : `${formatPrinted(receipt.total)} RSD`,
        date: receiptDate(receipt),
        href: { pathname: '/wallet/receipt/[id]', params: { id: receipt.id } },
        text: searchableText([
          title,
          receipt.company,
          receipt.shop,
          receipt.note,
          receipt.total === null ? null : minorToText(receipt.total),
          receipt.total === null ? null : formatPrinted(receipt.total),
          ...(items.get(receipt.id) ?? []),
        ]),
      };
    }),
  ];
}
