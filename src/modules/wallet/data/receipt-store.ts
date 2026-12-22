// Reading a receipt and telling other modules about it, shared by the hooks, the sync and the
// restore flow.
import { asc, eq } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { type DbTx, publish } from '@/lib/events';

import { walletReceiptItems, walletReceipts } from './schema';
import { receiptPayload, type StoredItem } from '../domain/receipt-events';
import { countsAsSpending } from '../domain/receipt-kind';

export type ReceiptRow = typeof walletReceipts.$inferSelect;
export type ReceiptItem = typeof walletReceiptItems.$inferSelect;
export type Receipt = ReceiptRow & { items: ReceiptItem[] };

type Reader = Pick<DbTx, 'select'>;

export const itemsOf = (db: Reader, receiptId: string): ReceiptItem[] =>
  db
    .select()
    .from(walletReceiptItems)
    .where(eq(walletReceiptItems.receiptId, receiptId))
    .orderBy(asc(walletReceiptItems.position))
    .all();

export function loadReceipt(id: string, db: Reader = getDb()): Receipt | null {
  const row = db.select().from(walletReceipts).where(eq(walletReceipts.id, id)).get();
  return row ? { ...row, items: itemsOf(db, id) } : null;
}

export const toStored = (i: ReceiptItem): StoredItem => ({
  name: i.name,
  quantity: i.quantity,
  unitPrice: i.unitPrice,
  total: i.total,
  unit: i.unit,
  vat: i.vat,
  position: i.position,
});

/** Whether other modules hear about this receipt: it was read, has a total and is money spent. */
export const isShared = (r: Pick<ReceiptRow, 'status' | 'kind' | 'total'>) =>
  r.status === 'ok' && r.total !== null && countsAsSpending(r.kind);

/** Publishes the receipt as it is in the database now, in the caller's transaction. */
export function publishReceipt(tx: DbTx, type: 'receipt.scanned' | 'receipt.updated', id: string) {
  const receipt = loadReceipt(id, tx);
  if (!receipt || !isShared(receipt)) return;
  publish(tx, { type, payload: receiptPayload(receipt, receipt.items.map(toStored)) });
}

/** Tells other modules the receipt is gone, or never was a purchase. */
export const publishDeleted = (tx: DbTx, r: Pick<ReceiptRow, 'id' | 'sourceKey'>) =>
  publish(tx, {
    type: 'receipt.deleted',
    payload: { version: 1, receiptId: r.id, sourceRef: r.sourceKey },
  });
