import { type HiveEvent, parseEvent, type StoredEvent } from './types';

/** Events older than this are deleted whether or not everyone read them (ADR 0003 §5). */
export const EVENT_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;

/** After this many failed tries an event is set aside, so it never blocks the ones behind it. */
export const MAX_ATTEMPTS = 3;
/** An event that was set aside is tried again after this long: an app update may have fixed it. */
export const RETRY_AFTER_MS = 24 * 60 * 60 * 1000;

const BATCH = 100;

/** An event a consumer could not handle. */
export type EventFailure = {
  eventId: number;
  attempts: number;
  error: string;
  /** Epoch milliseconds of the last try. */
  failedAt: number;
};

/** What the outbox needs from storage; the Drizzle adapter is in `store.ts`, tests use a fake. */
export interface EventStore<TTx = undefined> {
  append(row: { type: string; version: number; payload: unknown; createdAt: number }): number;
  readAfter(afterId: number, limit: number): StoredEvent[];
  /** The consumer's cursor, or null when it is not registered. */
  cursor(consumer: string): number | null;
  setCursor(consumer: string, lastEventId: number): void;
  /** Smallest cursor over registered consumers, null with none. */
  minCursor(): number | null;
  /** Deletes the events up to `id`, except those with a failure. */
  deleteUpTo(id: number): void;
  /** Deletes events by age, and the failures of events that are gone. */
  deleteOlderThan(createdAt: number): void;
  failures(consumer: string): EventFailure[];
  setFailure(consumer: string, failure: EventFailure): void;
  clearFailure(consumer: string, eventId: number): void;
  /** Runs `fn` atomically; a throw rolls everything back. */
  transaction<T>(fn: (store: EventStore<TTx>, tx: TTx) => T): T;
}

/** Saves the event in the caller's transaction (`store` must be bound to it). */
export function appendEvent(store: EventStore<unknown>, event: HiveEvent, now = Date.now()) {
  return store.append({
    type: event.type,
    version: event.payload.version,
    payload: event.payload,
    createdAt: now,
  });
}

/**
 * Handles the events after the consumer's cursor, in id order, and moves the cursor — all in one
 * transaction per batch, so a throw re-delivers (handlers must be idempotent). Unknown events are
 * skipped. A first call registers the consumer before the first event still kept (replay).
 *
 * A throw reaches the caller, but an event that failed `MAX_ATTEMPTS` times is set aside: it is
 * reported to `onSetAside`, the events behind it go through, and it is tried again once a day.
 * Returns how many events were handled.
 */
export function consumeEvents<TTx>(
  store: EventStore<TTx>,
  consumer: string,
  handler: (event: HiveEvent, tx: TTx) => void,
  now = Date.now(),
  expected: readonly string[] = [],
  onSetAside: (event: StoredEvent, error: unknown) => void = () => undefined,
): number {
  let handled = 0;
  for (;;) {
    let current: StoredEvent | undefined;
    try {
      const batch = store.transaction((tx, raw) => {
        const cursor = tx.cursor(consumer) ?? 0;
        const events = tx.readAfter(cursor, BATCH);
        const failures = tx.failures(consumer);
        const aside = new Set(failures.filter(isSetAside).map((f) => f.eventId));
        let count = 0;
        for (const stored of events) {
          const event = aside.has(stored.id) ? null : parseEvent(stored);
          if (!event) continue;
          current = stored;
          handler(event, raw);
          if (failures.length > 0) clearFailures(tx, consumer, failures, stored, event);
          count += 1;
        }
        current = undefined;
        tx.setCursor(consumer, events.at(-1)?.id ?? cursor);
        return { size: events.length, count };
      });
      handled += batch.count;
      if (batch.size < BATCH) break;
    } catch (error) {
      // Not a handler's doing (the database itself): nothing to set aside.
      if (!current) throw error;
      if (!noteFailure(store, consumer, current, error, now)) throw error;
      onSetAside(current, error);
    }
  }
  handled += retrySetAside(store, consumer, handler, now);
  prune(store, now, expected);
  return handled;
}

const isSetAside = (failure: EventFailure) => failure.attempts >= MAX_ATTEMPTS;

const messageOf = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)).slice(0, 200);

/** Counts a failed try, outside the rolled-back batch; true once the event is set aside. */
function noteFailure<TTx>(
  store: EventStore<TTx>,
  consumer: string,
  event: StoredEvent,
  error: unknown,
  now: number,
): boolean {
  return store.transaction((tx) => {
    const before = tx.failures(consumer).find((f) => f.eventId === event.id)?.attempts ?? 0;
    const failure = {
      eventId: event.id,
      attempts: before + 1,
      error: messageOf(error),
      failedAt: now,
    };
    tx.setFailure(consumer, failure);
    return isSetAside(failure);
  });
}

/**
 * After `event` was handled: its own failed tries are over, and so are those of older events about
 * the same receipt, whose state is out of date now (a retry would bring it back).
 */
function clearFailures<TTx>(
  tx: EventStore<TTx>,
  consumer: string,
  failures: readonly EventFailure[],
  stored: StoredEvent,
  event: HiveEvent,
) {
  for (const { eventId } of failures) {
    if (eventId > stored.id) continue;
    if (eventId === stored.id || receiptOf(tx, eventId) === event.payload.receiptId) {
      tx.clearFailure(consumer, eventId);
    }
  }
}

/** The stored event with this id, when it is still kept and readable. */
function eventById<TTx>(tx: EventStore<TTx>, id: number): HiveEvent | null {
  const stored = tx.readAfter(id - 1, 1)[0];
  return stored?.id === id ? parseEvent(stored) : null;
}

const receiptOf = <TTx>(tx: EventStore<TTx>, id: number) =>
  eventById(tx, id)?.payload.receiptId ?? null;

/** Tries the events set aside a day ago or more once more, each on its own. */
function retrySetAside<TTx>(
  store: EventStore<TTx>,
  consumer: string,
  handler: (event: HiveEvent, tx: TTx) => void,
  now: number,
): number {
  let handled = 0;
  for (const failure of store.failures(consumer)) {
    if (!isSetAside(failure) || now - failure.failedAt < RETRY_AFTER_MS) continue;
    try {
      store.transaction((tx, raw) => {
        const event = eventById(tx, failure.eventId);
        if (event) handler(event, raw);
        tx.clearFailure(consumer, failure.eventId);
      });
      handled += 1;
    } catch (error) {
      store.setFailure(consumer, {
        eventId: failure.eventId,
        attempts: failure.attempts + 1,
        error: messageOf(error),
        failedAt: now,
      });
    }
  }
  return handled;
}

/** How many events `consumer` could not handle and that were set aside. */
export const countSetAside = <TTx>(store: EventStore<TTx>, consumer: string): number =>
  store.failures(consumer).filter(isSetAside).length;

/**
 * The events `consumer` has not handled yet, without moving its cursor or registering it (a
 * consumer that is not registered would get everything still kept). Lets a consumer offer an
 * import before it commits to one.
 */
export function pendingEvents<TTx>(store: EventStore<TTx>, consumer: string): HiveEvent[] {
  // One transaction, so a prune or a publish between batches cannot skip or split events.
  return store.transaction((tx) => {
    const events: HiveEvent[] = [];
    let after = tx.cursor(consumer) ?? 0;
    for (;;) {
      const batch = tx.readAfter(after, BATCH);
      for (const stored of batch) {
        const event = parseEvent(stored);
        if (event) events.push(event);
      }
      after = batch.at(-1)?.id ?? after;
      if (batch.length < BATCH) return events;
    }
  });
}

/**
 * Deletes events every registered consumer has read, and events older than 90 days. While a
 * consumer in `expected` has not registered yet (e.g. it waits for the user to opt in), nothing is
 * deleted, whatever its age: that consumer still gets everything when it registers.
 */
export function prune<TTx>(
  store: EventStore<TTx>,
  now = Date.now(),
  expected: readonly string[] = [],
) {
  store.transaction((tx) => {
    if (expected.some((consumer) => tx.cursor(consumer) === null)) return;
    const min = tx.minCursor();
    if (min !== null) tx.deleteUpTo(min);
    tx.deleteOlderThan(now - EVENT_MAX_AGE_MS);
  });
}
