// Pure Money logic: the lines of one receipt shown as one row, and typed entries that look like a
// receipt that was scanned too. Tested in receipt-groups.test.ts.

import type { EntryLike } from './entries';
import { receiptIdOf } from './receipt-entries';

type Line = EntryLike & { sourceRef: string | null; note: string; businessId: string | null };

export type ReceiptGroup<T extends Line> = {
  kind: 'receipt';
  receiptId: string;
  /** The shop, as every line notes it. */
  shop: string;
  lines: T[];
  totalRsdMinor: number;
};
export type Row<T extends Line> = { kind: 'entry'; entry: T } | ReceiptGroup<T>;

const lineNumber = (entry: Line) => Number(/:(\d+)$/.exec(entry.sourceRef ?? '')?.[1] ?? 0);

/**
 * The rows of a list of entries: a receipt with several lines becomes one row, where its first line
 * was, with the lines in printed order. A receipt with one line stays an ordinary entry.
 */
export function collapseReceipts<T extends Line>(entries: readonly T[]): Row<T>[] {
  const byReceipt = new Map<string, T[]>();
  for (const entry of entries) {
    const id = receiptIdOf(entry.sourceRef);
    if (!id) continue;
    const lines = byReceipt.get(id);
    if (lines) lines.push(entry);
    else byReceipt.set(id, [entry]);
  }
  const shown = new Set<string>();
  return entries.flatMap((entry): Row<T>[] => {
    const receiptId = receiptIdOf(entry.sourceRef);
    const lines = receiptId ? byReceipt.get(receiptId) : undefined;
    if (!receiptId || !lines || lines.length < 2) return [{ kind: 'entry', entry }];
    if (shown.has(receiptId)) return [];
    shown.add(receiptId);
    return [
      {
        kind: 'receipt',
        receiptId,
        shop: lines.find((line) => line.note)?.note ?? 'Receipt',
        lines: [...lines].sort((a, b) => lineNumber(a) - lineNumber(b)),
        totalRsdMinor: lines.reduce((sum, line) => sum + line.amountRsdMinor, 0),
      },
    ];
  });
}

/**
 * Typed expenses that a scanned receipt probably repeats: same day, same owner, same total. Maps
 * the typed entry's id to the shop of that receipt. Entries of one receipt never match each other.
 */
export function likelyDuplicates(entries: readonly Line[]): Map<string, string> {
  const owner = (entry: Line) => `${entry.date} ${entry.space} ${entry.businessId ?? ''}`;
  const receipts = new Map<string, { shop: string; total: number; owner: string }>();
  for (const entry of entries) {
    const id = receiptIdOf(entry.sourceRef);
    if (!id) continue;
    const seen = receipts.get(id);
    if (seen) seen.total += entry.amountRsdMinor;
    else receipts.set(id, { shop: entry.note, total: entry.amountRsdMinor, owner: owner(entry) });
  }
  const shops = new Map<string, string>();
  for (const { shop, total, owner: who } of receipts.values()) shops.set(`${who} ${total}`, shop);
  const found = new Map<string, string>();
  for (const entry of entries) {
    if (entry.kind !== 'expense' || receiptIdOf(entry.sourceRef)) continue;
    const shop = shops.get(`${owner(entry)} ${entry.amountRsdMinor}`);
    if (shop !== undefined) found.set(entry.id, shop);
  }
  return found;
}
