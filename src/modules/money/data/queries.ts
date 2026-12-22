import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { and, asc, desc, eq, gte, inArray, lte } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import type { DbTx } from '@/lib/events';
import { toRsdMinor } from '@/utils/amount';
import { toIsoDate } from '@/utils/format-date';

import {
  type CategoryKind,
  type EntryKind,
  moneyBudgets,
  moneyCategories,
  moneyEntries,
  moneyItems,
  moneyPrefs,
  moneyRates,
  moneyRecurring,
  moneyShopCategories,
  type Space,
  spaces,
} from './schema';
import { missingKeys, normalizeName, seedList } from '../domain/categories';
import { newId } from '../domain/ids';
import type { ItemDraft } from '../domain/items';
import { shopNameKey, shopPrefKey } from '../domain/receipt-entries';

export type Category = typeof moneyCategories.$inferSelect;
export type Entry = typeof moneyEntries.$inferSelect;
export type Item = typeof moneyItems.$inferSelect;

// Hierarchical key factory — every key for this module comes from here (07 §1).
export const moneyKeys = {
  all: ['money'] as const,
  view: () => [...moneyKeys.all, 'view'] as const,
  categories: () => [...moneyKeys.all, 'categories'] as const,
  entries: () => [...moneyKeys.all, 'entries'] as const,
  items: () => [...moneyKeys.all, 'items'] as const,
  rates: () => [...moneyKeys.all, 'rates'] as const,
  budgets: () => [...moneyKeys.all, 'budgets'] as const,
  recurring: () => [...moneyKeys.all, 'recurring'] as const,
  receipts: () => [...moneyKeys.all, 'receipts'] as const,
};

const viewKey = 'view';

/** The saved view choice (`all`, `private` or a business id), or null when none; see resolveView. */
export const activeViewQuery = () =>
  queryOptions({
    queryKey: moneyKeys.view(),
    queryFn: async (): Promise<string | null> =>
      getDb().select().from(moneyPrefs).where(eq(moneyPrefs.key, viewKey)).get()?.value ?? null,
  });

export function useActiveView() {
  return useQuery(activeViewQuery());
}

export function useSetView() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (view: string) => {
      getDb()
        .insert(moneyPrefs)
        .values({ key: viewKey, value: view })
        .onConflictDoUpdate({ target: moneyPrefs.key, set: { value: view } })
        .run();
    },
    onMutate: (view) => queryClient.setQueryData(moneyKeys.view(), view),
    onSettled: () => queryClient.invalidateQueries({ queryKey: moneyKeys.view() }),
  });
}

/**
 * Writes the default categories if the table is empty (once; it is then never empty again), and
 * gives the ones written before keys existed their key.
 */
export function seedCategories(runner: ReturnType<typeof getDb> | DbTx) {
  const saved = runner.select().from(moneyCategories).all();
  if (saved.length === 0) {
    runner
      .insert(moneyCategories)
      .values(seedList.map((category, position) => ({ id: newId(), position, ...category })))
      .run();
    return;
  }
  for (const { id, key } of missingKeys(saved)) {
    runner.update(moneyCategories).set({ key }).where(eq(moneyCategories.id, id)).run();
  }
}

/** Every category of both spaces, archived ones included, in list order. */
export const categoriesQuery = () =>
  queryOptions({
    queryKey: moneyKeys.categories(),
    queryFn: async (): Promise<Category[]> => {
      const db = getDb();
      db.transaction((tx) => seedCategories(tx));
      return db.select().from(moneyCategories).orderBy(asc(moneyCategories.position)).all();
    },
  });

export function useCategories() {
  return useQuery(categoriesQuery());
}

export type CategoryDraft = {
  id?: string;
  space: Space;
  kind: CategoryKind;
  name: string;
  emoji: string;
};

/** Adds a category at the end, or renames/re-icons an existing one. */
export function useSaveCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, space, kind, name, emoji }: CategoryDraft) => {
      const clean = normalizeName(name);
      if (!clean) throw new Error('A category needs a name.');
      const db = getDb();
      if (id) {
        db.update(moneyCategories)
          .set({ name: clean, emoji })
          .where(eq(moneyCategories.id, id))
          .run();
        return;
      }
      const last = db
        .select({ position: moneyCategories.position })
        .from(moneyCategories)
        .orderBy(desc(moneyCategories.position))
        .limit(1)
        .get();
      const position = (last?.position ?? -1) + 1;
      db.insert(moneyCategories)
        .values({ id: newId(), space, kind, name: clean, emoji, position })
        .run();
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: moneyKeys.categories() }),
  });
}

/** A category with entries is archived, never deleted: old entries keep their category. */
export function useArchiveCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, archived }: { id: string; archived: boolean }) => {
      getDb()
        .update(moneyCategories)
        .set({ archivedAt: archived ? toIsoDate(new Date()) : null })
        .where(eq(moneyCategories.id, id))
        .run();
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: moneyKeys.categories() }),
  });
}

/** Puts the given categories in this order, in the places they hold now; the others stay put. */
export function useReorderCategories() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (ids: readonly string[]) => {
      getDb().transaction((tx) => {
        const places = tx
          .select({ position: moneyCategories.position })
          .from(moneyCategories)
          .where(inArray(moneyCategories.id, [...ids]))
          .orderBy(asc(moneyCategories.position))
          .all();
        ids.forEach((id, index) => {
          const place = places[index];
          if (!place) return;
          tx.update(moneyCategories)
            .set({ position: place.position })
            .where(eq(moneyCategories.id, id))
            .run();
        });
      });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: moneyKeys.categories() }),
  });
}

/**
 * Moves everything filed under `from` to `into` and removes `from`. Its budget moves too when
 * `into` has none; two budgets are not added up, `into` keeps its own.
 */
export function useMergeCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ from, into }: { from: string; into: string }) => {
      getDb().transaction((tx) => {
        const pair = tx
          .select()
          .from(moneyCategories)
          .where(inArray(moneyCategories.id, [from, into]))
          .all();
        const old = pair.find((category) => category.id === from);
        const kept = pair.find((category) => category.id === into);
        if (!old || !kept || old === kept || old.space !== kept.space || old.kind !== kept.kind) {
          throw new Error('These two categories cannot be merged.');
        }
        const moved = { categoryId: into };
        tx.update(moneyEntries).set(moved).where(eq(moneyEntries.categoryId, from)).run();
        tx.update(moneyItems).set(moved).where(eq(moneyItems.categoryId, from)).run();
        tx.update(moneyRecurring).set(moved).where(eq(moneyRecurring.categoryId, from)).run();
        tx.update(moneyShopCategories)
          .set(moved)
          .where(eq(moneyShopCategories.categoryId, from))
          .run();
        const budgeted = tx
          .select()
          .from(moneyBudgets)
          .where(eq(moneyBudgets.categoryId, into))
          .limit(1)
          .get();
        if (budgeted) tx.delete(moneyBudgets).where(eq(moneyBudgets.categoryId, from)).run();
        else tx.update(moneyBudgets).set(moved).where(eq(moneyBudgets.categoryId, from)).run();
        // Receipts find their category by the key, so it has to live on.
        if (old.key !== null && kept.key === null) {
          tx.update(moneyCategories)
            .set({ key: old.key })
            .where(eq(moneyCategories.id, into))
            .run();
        }
        tx.delete(moneyCategories).where(eq(moneyCategories.id, from)).run();
      });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: moneyKeys.all }),
  });
}

/** Which entries to read: one by id, or the days from `from` to `to` (both included). */
export type EntryScope = { id?: string; from?: string; to?: string };

const inScope = ({ id, from, to }: EntryScope) =>
  and(
    id === undefined ? undefined : eq(moneyEntries.id, id),
    from === undefined ? undefined : gte(moneyEntries.date, from),
    to === undefined ? undefined : lte(moneyEntries.date, to),
  );

/** Entries of every owner in a scope; without one, the whole history (Search only). */
export const entriesQuery = (scope: EntryScope = {}) =>
  queryOptions({
    queryKey: [...moneyKeys.entries(), scope] as const,
    queryFn: async (): Promise<Entry[]> =>
      getDb().select().from(moneyEntries).where(inScope(scope)).all(),
  });

/**
 * While a new range is read, the old one stays: screens ask for a month and its neighbours, so
 * stepping to the next month has its entries at once.
 */
const whileLoading = (scope: EntryScope) =>
  scope.id === undefined ? { placeholderData: keepPreviousData } : {};

export function useEntries(scope: EntryScope = {}) {
  return useQuery({ ...entriesQuery(scope), ...whileLoading(scope) });
}

/** The items of the entries in a scope. */
export const itemsQuery = (scope: EntryScope = {}) =>
  queryOptions({
    queryKey: [...moneyKeys.items(), scope] as const,
    queryFn: async (): Promise<Item[]> =>
      getDb()
        .select({ item: moneyItems })
        .from(moneyItems)
        .innerJoin(moneyEntries, eq(moneyItems.entryId, moneyEntries.id))
        .where(inScope(scope))
        .orderBy(asc(moneyItems.position))
        .all()
        .map(({ item }) => item),
  });

export function useItems(scope: EntryScope = {}) {
  return useQuery({ ...itemsQuery(scope), ...whileLoading(scope) });
}

export type EntryDraft = {
  /** Set when editing. */
  id?: string;
  space: Space;
  /** The business of a `business` entry; both halves of a payout carry the business it comes from. */
  businessId: string | null;
  kind: EntryKind;
  /** Negative for a refund, which only an expense can be. */
  amountMinor: number;
  currency: string;
  rate: number;
  /**
   * False when the rate was filled in by the app (or is what a bank charged for this one entry):
   * then it is not remembered as the rate of the day.
   */
  rateTyped?: boolean;
  date: string;
  note: string;
  /** Null for a payout, or when the entry is split into items. */
  categoryId: string | null;
  items: ItemDraft[];
};

const payoutId = (pairId: string, space: Space) => `${pairId}:${space}`;

/** Everything that was removed, so an Undo can put it back. */
export type Removed = { entries: Entry[]; items: Item[] };

function invalidateEntries(queryClient: ReturnType<typeof useQueryClient>) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: moneyKeys.entries() }),
    queryClient.invalidateQueries({ queryKey: moneyKeys.items() }),
    queryClient.invalidateQueries({ queryKey: moneyKeys.rates() }),
  ]);
}

/** The ids an entry stands for: both halves of a payout, else itself. */
function idsOf(tx: DbTx, entry: Pick<Entry, 'id' | 'pairId'>): string[] {
  if (!entry.pairId) return [entry.id];
  return tx
    .select({ id: moneyEntries.id })
    .from(moneyEntries)
    .where(eq(moneyEntries.pairId, entry.pairId))
    .all()
    .map((row) => row.id);
}

function removeEntries(tx: DbTx, ids: string[]) {
  tx.delete(moneyItems).where(inArray(moneyItems.entryId, ids)).run();
  tx.delete(moneyEntries).where(inArray(moneyEntries.id, ids)).run();
}

/**
 * Saves an entry. A payout is written as two halves, one in each space, sharing a pair id; the
 * RSD value is fixed here, so totals never move when a rate changes later. A rate the user typed
 * is remembered as the rate of that day.
 */
export function useSaveEntry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (draft: EntryDraft) => {
      const refund = draft.amountMinor < 0 && draft.kind === 'expense';
      if (draft.amountMinor <= 0 && !refund) throw new Error('An entry needs an amount.');
      const amountRsdMinor = toRsdMinor(draft.amountMinor, draft.rate);
      const base = {
        kind: draft.kind,
        amountMinor: draft.amountMinor,
        currency: draft.currency,
        rate: draft.rate,
        amountRsdMinor,
        date: draft.date,
        note: draft.note.trim(),
      };
      getDb().transaction((tx) => {
        const saved = draft.id
          ? tx.select().from(moneyEntries).where(eq(moneyEntries.id, draft.id)).get()
          : undefined;
        // An entry and a payout are stored differently (one row, or two sharing a pair id): when
        // the type crosses between them the old rows go, or both would count.
        const crossing = saved && (saved.kind === 'payout') !== (draft.kind === 'payout');
        if (crossing) removeEntries(tx, idsOf(tx, saved));
        const existing = crossing ? undefined : saved;
        const createdAt = saved?.createdAt ?? new Date().toISOString();

        if (draft.kind === 'payout') {
          const pairId = existing?.pairId ?? newId();
          for (const space of spaces) {
            const { businessId } = draft;
            tx.insert(moneyEntries)
              .values({
                ...base,
                id: payoutId(pairId, space),
                space,
                businessId,
                categoryId: null,
                pairId,
                createdAt,
              })
              .onConflictDoUpdate({ target: moneyEntries.id, set: { ...base, businessId } })
              .run();
          }
        } else {
          const id = existing?.id ?? newId();
          const changes = {
            ...base,
            space: draft.space,
            businessId: draft.space === 'business' ? draft.businessId : null,
            categoryId: draft.items.length > 0 ? null : draft.categoryId,
            // From before days of a rule were stored: its day was the date, which may change now.
            ...(existing?.recurringId && !existing.occurrenceDate
              ? { occurrenceDate: existing.date }
              : {}),
          };
          tx.insert(moneyEntries)
            .values({ ...changes, id, createdAt })
            .onConflictDoUpdate({ target: moneyEntries.id, set: changes })
            .run();
          tx.delete(moneyItems).where(eq(moneyItems.entryId, id)).run();
          draft.items.forEach((item, position) =>
            tx
              .insert(moneyItems)
              .values({ id: newId(), entryId: id, position, ...item })
              .run(),
          );
        }
        if (draft.currency !== 'RSD' && draft.rateTyped !== false) {
          const typed = { rate: draft.rate, source: 'manual' as const };
          tx.insert(moneyRates)
            .values({ currency: draft.currency, date: draft.date, ...typed })
            .onConflictDoUpdate({ target: [moneyRates.currency, moneyRates.date], set: typed })
            .run();
        }
      });
    },
    onSettled: () => invalidateEntries(queryClient),
  });
}

/** Deletes an entry (both halves of a payout) and hands back what went, for Undo. */
export function useDeleteEntry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string): Promise<Removed> => {
      const db = getDb();
      return db.transaction((tx) => {
        const entry = tx.select().from(moneyEntries).where(eq(moneyEntries.id, id)).get();
        if (!entry) return { entries: [], items: [] };
        const ids = idsOf(tx, entry);
        const entries = tx.select().from(moneyEntries).where(inArray(moneyEntries.id, ids)).all();
        const items = tx.select().from(moneyItems).where(inArray(moneyItems.entryId, ids)).all();
        removeEntries(tx, ids);
        return { entries, items };
      });
    },
    onSettled: () => invalidateEntries(queryClient),
  });
}

/** Puts back what a delete removed (Undo). */
export function useRestoreEntries() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ entries, items }: Removed) => {
      getDb().transaction((tx) => {
        for (const entry of entries)
          tx.insert(moneyEntries).values(entry).onConflictDoNothing().run();
        for (const item of items) tx.insert(moneyItems).values(item).onConflictDoNothing().run();
      });
    },
    onSettled: () => invalidateEntries(queryClient),
  });
}

export type ReceiptCategoryDraft = {
  /** The lines to refile: one, or all of a receipt. */
  ids: readonly string[];
  categoryId: string;
  /** Set to use the category for every receipt of this shop: those here and the ones to come. */
  shop?: string;
};

/**
 * Files lines of a receipt under another category. The choice stays when Wallet sends the receipt
 * again. For a whole shop it is remembered (by its PIB when known, else by name), and its earlier
 * receipts follow, except lines the user filed one by one.
 */
export function useSetReceiptCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ ids, categoryId, shop }: ReceiptCategoryDraft) => {
      getDb().transaction((tx) => {
        const category = tx
          .select()
          .from(moneyCategories)
          .where(eq(moneyCategories.id, categoryId))
          .get();
        if (!category) throw new Error('This category no longer exists.');
        tx.update(moneyEntries)
          .set({ categoryId, categoryManual: true })
          .where(inArray(moneyEntries.id, [...ids]))
          .run();
        if (shop === undefined) return;
        const tin = tx
          .select()
          .from(moneyPrefs)
          .where(eq(moneyPrefs.key, shopPrefKey(shop, category.space)))
          .get()?.value;
        for (const key of [shopNameKey(shop, category.space), ...(tin ? [tin] : [])]) {
          tx.insert(moneyShopCategories)
            .values({ tin: key, categoryId })
            .onConflictDoUpdate({ target: moneyShopCategories.tin, set: { categoryId } })
            .run();
        }
        tx.update(moneyEntries)
          .set({ categoryId })
          .where(
            and(
              eq(moneyEntries.source, 'wallet'),
              eq(moneyEntries.note, shop),
              eq(moneyEntries.space, category.space),
              eq(moneyEntries.categoryManual, false),
            ),
          )
          .run();
      });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: moneyKeys.entries() }),
  });
}

export const ratesQuery = () =>
  queryOptions({
    queryKey: moneyKeys.rates(),
    queryFn: async () => getDb().select().from(moneyRates).all(),
  });

export function useRates() {
  return useQuery(ratesQuery());
}

export type RateDraft = {
  currency: string;
  date: string;
  rate: number;
  /** The row being edited, when its currency or day changed: it goes, so no copy stays behind. */
  replaces?: { currency: string; date: string };
};

const rateRow = ({ currency, date }: { currency: string; date: string }) =>
  and(eq(moneyRates.currency, currency), eq(moneyRates.date, date));

/** A rate typed by hand for a currency on a day. */
export function useSaveRate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ currency, date, rate, replaces }: RateDraft) => {
      getDb().transaction((tx) => {
        if (replaces) tx.delete(moneyRates).where(rateRow(replaces)).run();
        tx.insert(moneyRates)
          .values({ currency, date, rate, source: 'manual' })
          .onConflictDoUpdate({
            target: [moneyRates.currency, moneyRates.date],
            set: { rate, source: 'manual' },
          })
          .run();
      });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: moneyKeys.rates() }),
  });
}

/** Forgets the rate of a day. Entries keep the rate they were saved with. */
export function useDeleteRate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (row: { currency: string; date: string }) => {
      getDb().delete(moneyRates).where(rateRow(row)).run();
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: moneyKeys.rates() }),
  });
}
