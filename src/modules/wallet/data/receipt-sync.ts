// Asking the tax office about receipts that are not read yet: one of them, or all that are due.
import { and, desc, eq, inArray, isNull, or } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { logAppError } from '@/lib/error-log';

import { fetchFiscal } from './fiscal-client';
import { publishReceipt, type ReceiptRow } from './receipt-store';
import { walletReceiptItems, walletReceipts } from './schema';
import { emptyReceipt, type ReceiptData } from '../domain/fiscal-parse';
import { newId } from '../domain/ids';
import { toStoredItem } from '../domain/receipt-events';
import { isDue, nextTryAt, outcome, type SyncResult } from '../domain/receipt-sync';

const asData = (r: ReceiptRow): ReceiptData => ({
  ...emptyReceipt,
  status: r.status,
  buyerTin: r.buyerTin,
  ownerManual: r.ownerManual,
  refund: r.refund,
});

/**
 * Waiting to be read. An "ok" receipt with neither a total nor a text came from an empty answer an
 * older version took for a receipt: it is asked again too.
 */
const isOpen = (r: Pick<ReceiptRow, 'status' | 'total' | 'journal'>) =>
  r.status !== 'ok' || (r.total === null && r.journal === null);

const openRows = or(
  inArray(walletReceipts.status, ['pending', 'failed']),
  and(isNull(walletReceipts.total), isNull(walletReceipts.journal)),
);

/** Requests on their way, so a receipt is never asked about twice at once. */
const inFlight = new Map<string, Promise<SyncResult>>();

/**
 * Asks the tax office about one receipt and saves what comes back. When it becomes OK, the
 * receipt and its `receipt.scanned` event are saved in one transaction. Offline changes nothing;
 * an office that is down leaves it as it was, to be asked again later.
 */
export function syncReceipt(id: string): Promise<SyncResult> {
  const running = inFlight.get(id);
  if (running) return running;
  const started = ask(id).finally(() => inFlight.delete(id));
  inFlight.set(id, started);
  return started;
}

async function ask(id: string): Promise<SyncResult> {
  const byId = eq(walletReceipts.id, id);
  const asked = getDb().select().from(walletReceipts).where(byId).get();
  if (!asked || !isOpen(asked)) return 'skipped';
  const answer = await fetchFiscal(asked.url);
  if (answer.kind === 'offline') return 'offline';

  return getDb().transaction((tx): SyncResult => {
    // Up to half a minute has passed: the receipt may be deleted, or given an owner, by now.
    const row = tx.select().from(walletReceipts).where(byId).get();
    if (!row || !isOpen(row)) return 'skipped';
    const now = Date.now();
    const result = outcome(asData(row), answer);
    if (result.kind === 'retry') {
      const attempts = row.attempts + 1;
      tx.update(walletReceipts)
        .set({
          // A busy office says nothing about a failed receipt: it does not use up its tries.
          attempts: row.status === 'failed' ? row.attempts : attempts,
          nextTryAt: nextTryAt('busy', attempts, now),
        })
        .where(byId)
        .run();
      return 'busy';
    }
    const data = result.data;
    if (data.status !== 'ok') {
      const attempts = row.status === 'failed' ? row.attempts + 1 : 1;
      tx.update(walletReceipts)
        .set({
          status: 'failed',
          error: data.error,
          attempts,
          nextTryAt: nextTryAt('failed', attempts, now),
        })
        .where(byId)
        .run();
      return 'failed';
    }
    tx.update(walletReceipts)
      .set({
        status: 'ok',
        company: data.company,
        shop: data.shop,
        address: data.address,
        city: data.city,
        tin: data.tin,
        total: data.total === null ? null : Math.round(data.total * 100),
        time: data.time,
        invoiceNumber: data.invoiceNumber,
        refund: data.refund,
        kind: data.kind,
        payment: data.payment,
        journal: data.journal,
        error: null,
        buyerTin: data.buyerTin,
        attempts: 0,
        nextTryAt: null,
      })
      .where(byId)
      .run();
    tx.delete(walletReceiptItems).where(eq(walletReceiptItems.receiptId, id)).run();
    data.items.map(toStoredItem).forEach((item, position) => {
      tx.insert(walletReceiptItems)
        .values({ id: newId(), receiptId: id, position, ...item })
        .run();
    });
    publishReceipt(tx, 'receipt.scanned', id);
    return 'ok';
  });
}

export type SyncSummary = Record<SyncResult, number>;

const PARALLEL = 3;
/** So many busy answers in a row mean the office is down: the rest waits for the next pass. */
const GIVE_UP_AFTER_BUSY = 3;

/**
 * Asks about the receipts still open, the newest first and a few at a time, until the phone turns
 * out to be offline. By itself only about those that are due (`isDue`); with `force` (pull to
 * refresh) about all of them. One receipt that cannot be saved never stops the others.
 */
export async function syncOpenReceipts({
  force = false,
  onChange,
}: {
  force?: boolean;
  /** After each receipt that was read or refused, to refresh what is on screen. */
  onChange?: () => void;
} = {}): Promise<SyncSummary> {
  const now = Date.now();
  const queue = getDb()
    .select({
      id: walletReceipts.id,
      status: walletReceipts.status,
      attempts: walletReceipts.attempts,
      nextTryAt: walletReceipts.nextTryAt,
    })
    .from(walletReceipts)
    .where(openRows)
    .orderBy(desc(walletReceipts.addedAt))
    .all()
    .filter((r) => force || isDue(r, now));

  const summary: SyncSummary = { ok: 0, failed: 0, offline: 0, busy: 0, skipped: 0 };
  let next = 0;
  let busyInARow = 0;
  let stopped = false;
  const worker = async () => {
    while (!stopped) {
      const receipt = queue[next];
      next += 1;
      if (!receipt) return;
      try {
        const result = await syncReceipt(receipt.id);
        summary[result] += 1;
        busyInARow = result === 'busy' ? busyInARow + 1 : 0;
        if (result === 'offline' || busyInARow >= GIVE_UP_AFTER_BUSY) stopped = true;
        if (result === 'ok' || result === 'failed') onChange?.();
      } catch (error) {
        logAppError('wallet.sync', error);
      }
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  return summary;
}
