import { getDb } from '@/lib/db/client';
import { logAppError } from '@/lib/error-log';

import { EVENT_CONSUMERS } from './consumers';
import { appendEvent, consumeEvents, countSetAside, pendingEvents } from './outbox';
import { type DbTx, drizzleEventStore } from './store';
import type { HiveEvent } from './types';

export type { HiveEvent, ReceiptEventItem, ReceiptEventKind, ReceiptPayloadV1 } from './types';
export type { DbTx } from './store';
export { EVENT_CONSUMERS } from './consumers';

const listeners = new Set<() => void>();

/** Called after a publish has been committed; pulling on app start/screen open stays the guarantee. */
export function onEvents(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Saves `event` in the caller's transaction `tx` (the one that saves the producer's data), so
 * both exist or neither does. Wakes listeners once the synchronous transaction has ended, and only
 * if it committed: a rolled-back event is not in the table, so nobody is woken for it.
 */
export function publish(tx: DbTx, event: HiveEvent) {
  const id = appendEvent(drizzleEventStore(tx), event);
  queueMicrotask(() => {
    if (!committed(id)) return;
    for (const listener of listeners) listener();
  });
}

/** Whether event `id` is in the table, or already read by everyone (and pruned). */
function committed(id: number) {
  const store = drizzleEventStore(getDb());
  if (store.readAfter(id - 1, 1)[0]?.id === id) return true;
  const min = store.minCursor();
  return min !== null && min >= id;
}

/** Handles the events this consumer has not seen; `handler` must be idempotent (ADR 0003). */
export function consume(consumer: string, handler: (event: HiveEvent, tx: DbTx) => void) {
  return consumeEvents(
    drizzleEventStore(getDb()),
    consumer,
    handler,
    Date.now(),
    EVENT_CONSUMERS,
    (event, error) => logAppError(`event ${event.type}`, error),
  );
}

/** How many events `consumer` keeps failing to handle; they are tried again once a day. */
export const setAsideCount = (consumer: string) =>
  countSetAside(drizzleEventStore(getDb()), consumer);

/** What `consumer` has not handled yet and whether it is registered, without changing either. */
export function pending(consumer: string) {
  const store = drizzleEventStore(getDb());
  return { registered: store.cursor(consumer) !== null, events: pendingEvents(store, consumer) };
}
