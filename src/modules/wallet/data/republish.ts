import { asc } from 'drizzle-orm';

import { type DbTx, publish } from '@/lib/events';

import { isShared, type ReceiptItem, toStored } from './receipt-store';
import { walletReceiptItems, walletReceipts } from './schema';
import { receiptPayload } from '../domain/receipt-events';

/**
 * Publishes `receipt.scanned` again for every receipt that counts, the oldest first. For after a
 * restore: the backup holds the receipts but not the events, so whoever builds on them would
 * otherwise never hear about a receipt scanned after its own data was saved. Consumers are
 * idempotent (ADR 0003), so a receipt they already know is only confirmed.
 */
export function republishReceipts(tx: DbTx): number {
  const items = new Map<string, ReceiptItem[]>();
  const lines = tx
    .select()
    .from(walletReceiptItems)
    .orderBy(asc(walletReceiptItems.position))
    .all();
  for (const item of lines) {
    const list = items.get(item.receiptId);
    if (list) list.push(item);
    else items.set(item.receiptId, [item]);
  }
  const receipts = tx
    .select()
    .from(walletReceipts)
    .orderBy(asc(walletReceipts.addedAt))
    .all()
    .filter(isShared);
  for (const receipt of receipts) {
    const payload = receiptPayload(receipt, (items.get(receipt.id) ?? []).map(toStored));
    publish(tx, { type: 'receipt.scanned', payload });
  }
  return receipts.length;
}
