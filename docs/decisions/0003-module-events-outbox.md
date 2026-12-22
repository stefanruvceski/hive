# ADR 0003 — Module events: a durable outbox in SQLite

- **Date:** 2026-11-04
- **Status:** Accepted
- **Decided by:** the maintainer (issue #80); details marked "agent" were decided while building
- **Amended:** 2026-12-22 — retention (5), failures (8), backups (9), receipt kind

## Context

Modules never import each other ([ADR 0001](0001-modules-sqlite-native-only.md)), yet Wallet receipts must reach Money, and a consumer may not have been opened yet or the app may be killed halfway. The shared database already exists, so the channel lives there.

## Decision

1. **Two core tables.** `core_events(id, type, version, payload JSON, created_at)` is append-only; `core_event_cursor(consumer, last_event_id)` holds one row per registered consumer.
2. **Publish in the producer's transaction.** `publish(tx, event)` inserts the event with the same `tx` that saves the producer's data, so both exist or neither does. A signal wakes listeners after the transaction ends (`onEvents`); pull on app start and on screen open stays the guarantee, the signal is only a hint.
3. **Consume with a cursor.** `consume(consumer, handler)` reads the events after the consumer's cursor, runs the handler for each and moves the cursor in one transaction (the handler gets the same `tx` for its own writes). A crash in between rolls everything back, so events are re-delivered: **handlers must be idempotent**, normally with a unique `source_ref` column on the consumer's own table (an upsert or ignore on conflict).
4. **Replay.** A consumer registers on its first `consume`, with its cursor before the first event still kept, so data published earlier can be imported.
5. **Retention.** An event is deleted once every expected consumer (`src/lib/events/consumers.ts`) has registered and read it, and after 90 days at most. While an expected consumer has not registered, nothing is deleted, whatever its age: Money waits for the user's yes, and a user who opens it after half a year must still be offered every receipt. (Before the amendment the 90 days applied always, which lost those receipts. An install that has already lost some gets them announced once more, see 9.)
6. **Versioned payloads.** `version` is part of the payload (and a column). Consumers handle every version still in the table; an unknown type or version is skipped and the cursor moves on.
7. **Update and delete are events too.** A producer publishes `receipt.updated` (full new state) and `receipt.deleted` (the id); consumers keep their own copy in step by `source_ref`.
8. **An event that can't be handled is set aside.** A throwing handler still rolls its batch back and reaches the caller, but the try is counted in `core_event_failures(consumer, event_id, attempts, error, failed_at)`. After 3 tries the event is stepped over, so the ones behind it get through; it is noted in the error log (`logAppError`), kept, and tried again once a day (an app update may have fixed the handler) until it is 90 days old. A newer event about the same receipt that goes through replaces it. `setAsideCount(consumer)` tells a screen how many there are.
9. **Backups carry the outbox.** A backup holds the events a consumer had not handled and which consumers had registered. A restore empties the outbox in its own transaction (the events describe the data being replaced) and puts the backup's in. For a file from before this, Wallet announces every receipt that counts again (`republishReceipts`); the same happens once on an install where Money never registered. Consumers are idempotent, so receiving a receipt twice is safe.

## Not chosen

- **An in-memory bus**: loses events when the app is killed or a module has not been opened yet.
- **Full event sourcing**: state is not rebuilt from events; the events are a hand-off, deleted after delivery, and each module's tables stay the source of truth.

## Consequences

- One migration; no UI. Code in `src/lib/events/` (pure outbox logic over a small store interface, tested with an in-memory fake; a Drizzle adapter).
- Contract v1: `receipt.scanned`, `receipt.updated`, `receipt.deleted`. Fields added to v1 are optional (`shopPib`, `refund`, `kind`), so events already stored stay valid.
- `kind` says what the paper is (`normal`, `advance`, `proforma`, `copy`, `training`; missing = `normal`). Only the first two are money spent: Wallet publishes nothing for the others, and `receipt.deleted` when a receipt turns out to be one. A payload may have no items, or items that do not add up to the total; the consumer accounts for the difference.

## Consumers

- **Money (#84)** reads `receipt.*` as `consumer = 'money'` and keeps one expense entry per receipt line (`source = 'wallet'`, `source_ref = wallet:<receiptId>:<line>`, unique). A refund is a negative total, so its entries are negative expenses. The first time, receipts already scanned are only _offered_ (`pending()` peeks without registering); once Money has said yes it follows every event on open and when the producer signals. Money names a new business `Business <PIB>` because the payload carries the buyer PIB only; the user renames it.
