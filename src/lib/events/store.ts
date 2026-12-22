import { and, asc, eq, gt, lt, lte, min, notInArray } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { coreEventCursor, coreEventFailures, coreEvents } from '@/lib/db/schema';

import type { EventStore } from './outbox';
import type { StoredEvent } from './types';

type Db = ReturnType<typeof getDb>;
/** A Drizzle transaction (what `db.transaction` hands its callback). */
export type DbTx = Parameters<Parameters<Db['transaction']>[0]>[0];
type Runner = Db | DbTx;

/** Text that is not JSON becomes null: no event has that shape, so consumers skip it. */
function parsePayload(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** The outbox over a Drizzle database or transaction. */
export function drizzleEventStore(runner: Runner): EventStore<DbTx> {
  const store: EventStore<DbTx> = {
    append(row) {
      const inserted = runner
        .insert(coreEvents)
        .values({
          type: row.type,
          version: row.version,
          payload: JSON.stringify(row.payload),
          createdAt: row.createdAt,
        })
        .returning({ id: coreEvents.id })
        .get();
      return inserted.id;
    },
    readAfter(afterId, limit) {
      return runner
        .select()
        .from(coreEvents)
        .where(gt(coreEvents.id, afterId))
        .orderBy(asc(coreEvents.id))
        .limit(limit)
        .all()
        .map((r): StoredEvent => ({
          id: r.id,
          type: r.type,
          version: r.version,
          payload: parsePayload(r.payload),
          createdAt: r.createdAt,
        }));
    },
    cursor(consumer) {
      const row = runner
        .select()
        .from(coreEventCursor)
        .where(eq(coreEventCursor.consumer, consumer))
        .get();
      return row ? row.lastEventId : null;
    },
    setCursor(consumer, lastEventId) {
      runner
        .insert(coreEventCursor)
        .values({ consumer, lastEventId })
        .onConflictDoUpdate({ target: coreEventCursor.consumer, set: { lastEventId } })
        .run();
    },
    minCursor() {
      const row = runner
        .select({ value: min(coreEventCursor.lastEventId) })
        .from(coreEventCursor)
        .get();
      return row?.value ?? null;
    },
    deleteUpTo(id) {
      // An event that was set aside stays for another try, until it is too old.
      const failed = runner.select({ id: coreEventFailures.eventId }).from(coreEventFailures);
      runner
        .delete(coreEvents)
        .where(and(lte(coreEvents.id, id), notInArray(coreEvents.id, failed)))
        .run();
    },
    deleteOlderThan(createdAt) {
      runner.delete(coreEvents).where(lt(coreEvents.createdAt, createdAt)).run();
      const kept = runner.select({ id: coreEvents.id }).from(coreEvents);
      runner.delete(coreEventFailures).where(notInArray(coreEventFailures.eventId, kept)).run();
    },
    failures(consumer) {
      return runner
        .select()
        .from(coreEventFailures)
        .where(eq(coreEventFailures.consumer, consumer))
        .orderBy(asc(coreEventFailures.eventId))
        .all();
    },
    setFailure(consumer, failure) {
      runner
        .insert(coreEventFailures)
        .values({ consumer, ...failure })
        .onConflictDoUpdate({
          target: [coreEventFailures.consumer, coreEventFailures.eventId],
          set: failure,
        })
        .run();
    },
    clearFailure(consumer, eventId) {
      runner
        .delete(coreEventFailures)
        .where(
          and(eq(coreEventFailures.consumer, consumer), eq(coreEventFailures.eventId, eventId)),
        )
        .run();
    },
    transaction(fn) {
      return (runner as Db).transaction((tx) => fn(drizzleEventStore(tx), tx));
    },
  };
  return store;
}
