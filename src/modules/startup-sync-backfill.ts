import { eq } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { settings } from '@/lib/db/schema';
import { pending } from '@/lib/events';

import { republishReceipts } from './wallet/data/republish';

/** A row of its own in `settings`; the app's preferences skip keys they do not know. */
const DONE = 'receipts-republished';

/**
 * Announces Wallet's receipts once more while Money has never read any. Until now an event was
 * deleted after 90 days even if Money was not opened by then, so older receipts would not be
 * offered to it. Runs once; receiving a receipt twice is safe (ADR 0003).
 */
export function republishForNewConsumer(): void {
  if (pending('money').registered) return;
  getDb().transaction((tx) => {
    if (tx.select().from(settings).where(eq(settings.key, DONE)).get()) return;
    republishReceipts(tx);
    tx.insert(settings).values({ key: DONE, value: 'true' }).run();
  });
}
