// What is on its way between apps, for the all-apps backup: without it a receipt Money had not read
// yet would never reach Money after a restore (the outbox itself is not a backed-up table).
import type { OutboxBackup } from '@/lib/backup/app-backup';
import { getDb } from '@/lib/db/client';
import { coreEventCursor, coreEventFailures, coreEvents } from '@/lib/db/schema';

import { EVENT_CONSUMERS } from './consumers';
import { type DbTx, drizzleEventStore } from './store';

/** The events some consumer has not handled, and which consumers had started reading. */
export function readOutbox(): OutboxBackup {
  const store = drizzleEventStore(getDb());
  const cursors = EVENT_CONSUMERS.map((name) => ({ name, at: store.cursor(name) }));
  const readByAll = Math.min(...cursors.map(({ at }) => at ?? 0));
  const aside = new Set(
    EVENT_CONSUMERS.flatMap((name) => store.failures(name)).map((f) => f.eventId),
  );
  return {
    registered: cursors.filter(({ at }) => at !== null).map(({ name }) => name),
    pending: store
      .readAfter(0, Number.MAX_SAFE_INTEGER)
      .filter((event) => event.id > readByAll || aside.has(event.id))
      .map(({ type, version, payload, createdAt }) => ({ type, version, payload, createdAt })),
  };
}

/** Empties the outbox: its events describe data that is being replaced. */
export function clearOutbox(tx: DbTx): void {
  tx.delete(coreEvents).run();
  tx.delete(coreEventFailures).run();
}

/**
 * Fills an emptied outbox as it was at the backup. Everything in it is unread, so a consumer that
 * had started reading begins before the first event; the others are forgotten and will ask the user
 * again, as they would have.
 */
export function restoreOutbox(tx: DbTx, outbox: OutboxBackup): void {
  const store = drizzleEventStore(tx);
  tx.delete(coreEventCursor).run();
  for (const event of outbox.pending) store.append(event);
  for (const consumer of outbox.registered) store.setCursor(consumer, 0);
}
