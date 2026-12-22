import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { and, asc, eq, gte, inArray, lt } from 'drizzle-orm';
import { useEffect } from 'react';

import { businessKeys, ensureBusiness } from '@/hooks/use-businesses';
import { consume, type DbTx, type HiveEvent, onEvents, pending } from '@/lib/events';

import { moneyKeys, seedCategories } from './queries';
import {
  moneyCategories,
  moneyEntries,
  moneyItems,
  moneyPrefs,
  moneyShopCategories,
  type Space,
} from './schema';
import { findDefault } from '../domain/categories';
import { newId } from '../domain/ids';
import {
  categoryNameForEntry,
  planEvent,
  type ReceiptEntry,
  reconcile,
  shopNameKey,
  shopPrefKey,
  shopTinKey,
} from '../domain/receipt-entries';

// Wallet receipts become Money entries (issue #84, ADR 0003). Money is a consumer of the events
// outbox: it never imports Wallet. Handlers are idempotent through the unique `source_ref`.

const CONSUMER = 'money';
const SOURCE = 'wallet';

type Category = typeof moneyCategories.$inferSelect;

/**
 * What stays the same from receipt to receipt, read once per import: a first import handles
 * hundreds of receipts, and reading the lists for every line made it take seconds.
 */
type Lookups = {
  categories: Category[];
  /** Category chosen for a shop, by its key (`shopTinKey`, `shopNameKey`). */
  shops: Map<string, string>;
  /** Business id by PIB. */
  businesses: Map<string, string>;
  /** Shop names whose PIB is noted already. */
  noted: Set<string>;
};

function readLookups(tx: DbTx): Lookups {
  seedCategories(tx);
  return {
    categories: tx.select().from(moneyCategories).orderBy(asc(moneyCategories.position)).all(),
    shops: new Map(
      tx
        .select()
        .from(moneyShopCategories)
        .all()
        .map((row) => [row.tin, row.categoryId]),
    ),
    businesses: new Map(),
    noted: new Set(),
  };
}

function businessOf(tx: DbTx, lookups: Lookups, pib: string | null): string | null {
  if (pib === null) return null;
  const known = lookups.businesses.get(pib);
  if (known) return known;
  const id = ensureBusiness(tx, pib, `Business ${pib}`);
  lookups.businesses.set(pib, id);
  return id;
}

/** The category chosen for the shop, else the one Money picks for the line. */
function categoryFor(lookups: Lookups, e: ReceiptEntry, space: Space): string | null {
  const chosen =
    (e.shopPib ? lookups.shops.get(shopTinKey(e.shopPib, space)) : undefined) ??
    lookups.shops.get(shopNameKey(e.shop, space));
  const live = lookups.categories.find(
    (c) => c.id === chosen && c.space === space && c.archivedAt === null,
  );
  return (
    (live ?? findDefault(lookups.categories, space, categoryNameForEntry(e, space)))?.id ?? null
  );
}

/** Remembers a shop's PIB by its name: "always this category" is asked on an entry, which has only the name. */
function noteShop(tx: DbTx, lookups: Lookups, e: ReceiptEntry, space: Space) {
  if (!e.shopPib) return;
  const key = shopPrefKey(e.shop, space);
  if (lookups.noted.has(key)) return;
  lookups.noted.add(key);
  const value = shopTinKey(e.shopPib, space);
  tx.insert(moneyPrefs)
    .values({ key, value })
    .onConflictDoUpdate({ target: moneyPrefs.key, set: { value } })
    .run();
}

function write(tx: DbTx, lookups: Lookups, receiptId: string, entries: readonly ReceiptEntry[]) {
  // A range over the unique index on source_ref (":" is right before ";"); LIKE would read the
  // whole table for every receipt.
  const existing = tx
    .select({
      id: moneyEntries.id,
      sourceRef: moneyEntries.sourceRef,
      categoryId: moneyEntries.categoryId,
      categoryManual: moneyEntries.categoryManual,
      space: moneyEntries.space,
    })
    .from(moneyEntries)
    .where(
      and(
        gte(moneyEntries.sourceRef, `wallet:${receiptId}:`),
        lt(moneyEntries.sourceRef, `wallet:${receiptId};`),
      ),
    )
    .all();
  const { upsert, remove } = reconcile(existing, entries);
  if (remove.length > 0) {
    tx.delete(moneyItems).where(inArray(moneyItems.entryId, remove)).run();
    tx.delete(moneyEntries).where(inArray(moneyEntries.id, remove)).run();
  }
  const saved = new Map(existing.map((entry) => [entry.sourceRef, entry]));
  const added: (typeof moneyEntries.$inferInsert)[] = [];
  for (const e of upsert) {
    const space: Space = e.pib ? 'business' : 'private';
    noteShop(tx, lookups, e, space);
    const before = saved.get(e.sourceRef);
    // A category the user picked stays, unless the receipt moved to the other category list.
    const kept = before?.categoryManual === true && before.space === space;
    const row = {
      space,
      businessId: businessOf(tx, lookups, e.pib),
      kind: 'expense' as const,
      amountMinor: e.amountMinor,
      currency: 'RSD',
      rate: 1,
      amountRsdMinor: e.amountMinor,
      categoryId: kept ? before.categoryId : categoryFor(lookups, e, space),
      categoryManual: kept,
      date: e.date,
      note: e.note,
      itemName: e.name || null,
    };
    if (before) tx.update(moneyEntries).set(row).where(eq(moneyEntries.id, before.id)).run();
    else
      added.push({
        id: newId(),
        ...row,
        createdAt: new Date().toISOString(),
        source: SOURCE,
        sourceRef: e.sourceRef,
      });
  }
  // SQLite takes a limited number of values per statement.
  for (let at = 0; at < added.length; at += 50) {
    tx.insert(moneyEntries)
      .values(added.slice(at, at + 50))
      .run();
  }
}

/** A handler for one run of the outbox: the first event reads the lookups, the others share them. */
export function receiptEventHandler() {
  let lookups: Lookups | null = null;
  return (event: HiveEvent, tx: DbTx) => {
    const { receiptId, entries } = planEvent(event);
    try {
      lookups ??= readLookups(tx);
      write(tx, lookups, receiptId, entries);
    } catch (error) {
      // The transaction is undone, and with it a category or business the lookups remember.
      lookups = null;
      throw error;
    }
  };
}

/** Applies one receipt event to Money's entries; running it twice changes nothing. */
export function applyReceiptEvent(event: HiveEvent, tx: DbTx) {
  receiptEventHandler()(event, tx);
}

export type ReceiptSyncState = {
  /** Money has not read the outbox yet. */
  registered: boolean;
  /** Scanned receipts waiting to be imported. */
  waiting: number;
};

function readState(): ReceiptSyncState {
  const { registered, events } = pending(CONSUMER);
  return { registered, waiting: events.filter((e) => e.type === 'receipt.scanned').length };
}

const syncStateQuery = () =>
  queryOptions({ queryKey: moneyKeys.receipts(), queryFn: async () => readState() });

/**
 * Keeps Money in step with Wallet. Once Money has read the outbox it follows every receipt event
 * as it happens and on each open; before that, the receipts already scanned are only offered
 * (`waiting`, `importNow`) — except when there are none, when Money just registers.
 */
export function useReceiptSync(): {
  /** Receipts waiting for the user's yes; 0 when there is nothing to ask. */
  waiting: number;
  importNow: () => void;
  importing: boolean;
  /** The last import did not go through; `importNow` tries again. */
  failed?: boolean;
} {
  const queryClient = useQueryClient();
  const state = useQuery(syncStateQuery());
  const registered = state.data?.registered;
  const run = useMutation({
    mutationFn: async () => {
      // The first import can hold many receipts and runs in one go: let "Importing…" show first.
      if (registered === false) await new Promise((resolve) => setTimeout(resolve, 50));
      return consume(CONSUMER, receiptEventHandler());
    },
    onSuccess: async (handled) => {
      // Most runs find nothing new; then nothing is read again.
      const keys = [
        ...(handled > 0 || registered !== true ? [moneyKeys.receipts()] : []),
        ...(handled > 0 ? [moneyKeys.entries(), businessKeys.all, moneyKeys.categories()] : []),
      ];
      await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
    onError: () => queryClient.invalidateQueries({ queryKey: moneyKeys.receipts() }),
  });
  const { mutate } = run;
  const waiting = state.data?.waiting ?? 0;
  const ready = registered === true || (registered === false && waiting === 0);

  useEffect(() => {
    if (ready) mutate();
  }, [ready, mutate]);
  useEffect(
    () =>
      onEvents(() => {
        if (registered) mutate();
      }),
    [registered, mutate],
  );

  return {
    waiting: registered === false ? waiting : 0,
    importNow: () => mutate(),
    importing: run.isPending,
    failed: run.isError,
  };
}
