import {
  type QueryClient,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { and, asc, eq, gte, inArray, isNotNull, isNull, like, lt, or } from 'drizzle-orm';
import { useRef, useState } from 'react';

import { getDb } from '@/lib/db/client';

import { rememberDeletedReceipt } from './deleted-receipt';
import { walletKeys } from './queries';
import {
  loadReceipt,
  publishDeleted,
  publishReceipt,
  type Receipt,
  type ReceiptItem,
  type ReceiptRow,
  toStored,
} from './receipt-store';
import { syncOpenReceipts, syncReceipt, type SyncSummary } from './receipt-sync';
import { pickZipFolder, saveZip } from './receipt-zip-file';
import { walletReceiptItems, walletReceipts, walletShopAliases } from './schema';
import { groupsFromRows } from '../domain/aliases';
import { journalItems, receiptKey, verificationUrl } from '../domain/fiscal-parse';
import { newId } from '../domain/ids';
import type { KeptReceipt } from '../domain/keep-reminders';
import { repriced, toStoredItem } from '../domain/receipt-events';
import {
  allReceipts,
  ExportCancelledError,
  type ExportProgress,
  filterReceipts,
  type ReceiptFilter,
  receiptsZipAsync,
  receiptsZipName,
} from '../domain/receipt-export';
import { countsAsSpending, printedKind } from '../domain/receipt-kind';
import { sortReceipts } from '../domain/receipt-stats';
import type { SyncResult } from '../domain/receipt-sync';
import { shopOf } from '../domain/shop-brands';

export type { Receipt, ReceiptItem } from './receipt-store';

export type ReceiptListLine = Pick<ReceiptItem, 'id' | 'receiptId' | 'name' | 'quantity' | 'total'>;
/** A receipt as the list needs it: the printed text and the link stay in the database. */
export type ReceiptListItem = Omit<ReceiptRow, 'url' | 'journal'> & {
  items: readonly ReceiptListLine[];
};

export const receiptKeys = {
  all: () => [...walletKeys.all, 'receipts'] as const,
  list: () => [...receiptKeys.all(), 'list'] as const,
  month: (month: string) => [...receiptKeys.all(), 'month', month] as const,
  detail: (id: string) => [...receiptKeys.all(), 'detail', id] as const,
  kept: () => [...receiptKeys.all(), 'kept'] as const,
  miscounted: () => [...receiptKeys.all(), 'miscounted'] as const,
  // Not under all(): refreshing the receipts must not ask the tax office again.
  sync: () => [...walletKeys.all, 'receipt-sync'] as const,
};

const refreshReceipts = (client: QueryClient) =>
  client.invalidateQueries({ queryKey: receiptKeys.all() });

const listColumns = {
  id: walletReceipts.id,
  sourceKey: walletReceipts.sourceKey,
  status: walletReceipts.status,
  company: walletReceipts.company,
  shop: walletReceipts.shop,
  address: walletReceipts.address,
  city: walletReceipts.city,
  tin: walletReceipts.tin,
  total: walletReceipts.total,
  time: walletReceipts.time,
  invoiceNumber: walletReceipts.invoiceNumber,
  refund: walletReceipts.refund,
  kind: walletReceipts.kind,
  payment: walletReceipts.payment,
  note: walletReceipts.note,
  error: walletReceipts.error,
  addedAt: walletReceipts.addedAt,
  buyerTin: walletReceipts.buyerTin,
  ownerManual: walletReceipts.ownerManual,
  starred: walletReceipts.starred,
  keepUntil: walletReceipts.keepUntil,
  attempts: walletReceipts.attempts,
  nextTryAt: walletReceipts.nextTryAt,
};

/** Each receipt's lines, found in one pass over all of them. */
function byReceipt<T extends { receiptId: string }>(items: readonly T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const list = groups.get(item.receiptId);
    if (list) list.push(item);
    else groups.set(item.receiptId, [item]);
  }
  return groups;
}

export const receiptsQuery = () =>
  queryOptions({
    queryKey: receiptKeys.list(),
    queryFn: async (): Promise<ReceiptListItem[]> => {
      const db = getDb();
      const rows = db.select(listColumns).from(walletReceipts).all();
      const items = byReceipt(
        db
          .select({
            id: walletReceiptItems.id,
            receiptId: walletReceiptItems.receiptId,
            name: walletReceiptItems.name,
            quantity: walletReceiptItems.quantity,
            total: walletReceiptItems.total,
          })
          .from(walletReceiptItems)
          .orderBy(asc(walletReceiptItems.position))
          .all(),
      );
      return sortReceipts(rows.map((r) => ({ ...r, items: items.get(r.id) ?? [] })));
    },
  });

export const receiptQuery = (id: string) =>
  queryOptions({
    queryKey: receiptKeys.detail(id),
    queryFn: async (): Promise<Receipt | null> => loadReceipt(id),
  });

export const useReceipts = () => useQuery(receiptsQuery());
export const useReceipt = (id: string) => useQuery(receiptQuery(id));

/** What Home shows: only this month's receipts, and whether there is any other. */
export const monthQuery = (month: string) =>
  queryOptions({
    queryKey: receiptKeys.month(month),
    queryFn: async () => {
      const db = getDb();
      const [year = 0, number = 1] = month.split('-').map(Number);
      const start = new Date(year, number - 1, 1).getTime();
      const end = new Date(year, number, 1).getTime();
      const receipts = db
        .select({
          status: walletReceipts.status,
          total: walletReceipts.total,
          time: walletReceipts.time,
          addedAt: walletReceipts.addedAt,
          kind: walletReceipts.kind,
        })
        .from(walletReceipts)
        .where(
          or(
            like(walletReceipts.time, `${month}-%`),
            // Not read yet: it counts for the day it was scanned.
            and(
              isNull(walletReceipts.time),
              gte(walletReceipts.addedAt, start),
              lt(walletReceipts.addedAt, end),
            ),
          ),
        )
        .all();
      const any = db.select({ id: walletReceipts.id }).from(walletReceipts).limit(1).get();
      return { receipts, hasReceipts: any !== undefined };
    },
  });
export const useMonthReceipts = (month: string) => useQuery(monthQuery(month));

/** Receipts with a last day to return them, for the reminders. */
export const keptQuery = () =>
  queryOptions({
    queryKey: receiptKeys.kept(),
    queryFn: async (): Promise<KeptReceipt[]> => {
      const { id, company, shop, tin, keepUntil } = walletReceipts;
      const shops = groupsFromRows(
        getDb().select().from(walletShopAliases).orderBy(asc(walletShopAliases.position)).all(),
      );
      return getDb()
        .select({ id, company, shop, tin, keepUntil })
        .from(walletReceipts)
        .where(isNotNull(keepUntil))
        .all()
        .flatMap((r) =>
          r.keepUntil === null
            ? []
            : [{ id: r.id, name: shopOf(r, shops)[1], keepUntil: r.keepUntil }],
        );
    },
  });
export const useKeptReceipts = () => useQuery(keptQuery());

/** Receipts that are due are asked about when the Receipts tab opens. */
export const syncQuery = () =>
  queryOptions({
    queryKey: receiptKeys.sync(),
    staleTime: 0,
    queryFn: ({ client }): Promise<SyncSummary> =>
      syncOpenReceipts({ onChange: () => void refreshReceipts(client) }),
  });

/** Reads open receipts while the tab is open; `refresh` (pull to refresh) asks about all of them. */
export function useSyncReceipts() {
  const queryClient = useQueryClient();
  const [isRefreshing, setIsRefreshing] = useState(false);
  useQuery(syncQuery());
  const refresh = async (): Promise<SyncSummary | undefined> => {
    setIsRefreshing(true);
    const done = await syncOpenReceipts({
      force: true,
      onChange: () => void refreshReceipts(queryClient),
    }).catch(() => undefined);
    await refreshReceipts(queryClient);
    setIsRefreshing(false);
    return done;
  };
  return { refresh, isRefreshing };
}

export type AddResult = {
  id: string;
  duplicate: boolean;
  /** How asking the tax office about a new receipt ended. */
  sync?: SyncResult;
};

/**
 * Saves a scanned or pasted link at once as Pending and shows it, then asks about that receipt
 * alone, ahead of older ones still waiting. The same receipt twice is one.
 */
export function useAddReceipt() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (text: string): Promise<AddResult> => {
      const url = verificationUrl(text);
      if (!url) throw new Error('This is not a Serbian fiscal receipt QR code.');
      const sourceKey = receiptKey(url);
      const db = getDb();
      const existing = db
        .select({ id: walletReceipts.id })
        .from(walletReceipts)
        .where(eq(walletReceipts.sourceKey, sourceKey))
        .get();
      if (existing) return { id: existing.id, duplicate: true };
      const id = newId();
      db.insert(walletReceipts).values({ id, url, sourceKey, addedAt: Date.now() }).run();
      void refreshReceipts(queryClient);
      return { id, duplicate: false, sync: await syncReceipt(id) };
    },
    onSettled: () => refreshReceipts(queryClient),
  });
}

function useInvalidating<TVars, TResult>(
  fn: (vars: TVars) => TResult,
  onError?: (vars: TVars) => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: TVars): Promise<TResult> => fn(vars),
    onSuccess: () => refreshReceipts(queryClient),
    onError: (_, vars) => onError?.(vars),
  });
}

/** Changes that no total or price depends on: only the list and this receipt are read again. */
function useEditDetails<TVars extends { id: string }>(
  change: (vars: TVars) => Partial<Pick<ReceiptRow, 'note' | 'keepUntil'>>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: TVars): Promise<void> => {
      getDb().update(walletReceipts).set(change(vars)).where(eq(walletReceipts.id, vars.id)).run();
    },
    onSuccess: (_, { id }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: receiptKeys.list() }),
        queryClient.invalidateQueries({ queryKey: receiptKeys.detail(id) }),
        queryClient.invalidateQueries({ queryKey: receiptKeys.kept() }),
      ]),
  });
}

/** The note: not part of what other modules read. */
export const useEditReceiptNote = () =>
  useEditDetails(({ note }: { id: string; note: string }) => ({ note: note.trim() }));

/** Until when the receipt is worth keeping (`YYYY-MM-DD`), or null for no date. */
export const useKeepReceipt = () =>
  useEditDetails(({ keepUntil }: { id: string; keepUntil: string | null }) => ({ keepUntil }));

/** Who the receipt belongs to: a PIB, or null for personal. The choice survives a refetch. */
export const useSetReceiptOwner = () =>
  useInvalidating(({ id, buyerTin }: { id: string; buyerTin: string | null }) => {
    getDb().transaction((tx) => {
      tx.update(walletReceipts)
        .set({ buyerTin, ownerManual: true })
        .where(eq(walletReceipts.id, id))
        .run();
      publishReceipt(tx, 'receipt.updated', id);
    });
  });

/** A corrected price or quantity; the line total follows. */
export const useEditReceiptItem = () =>
  useInvalidating(
    ({
      receiptId,
      itemId,
      quantity,
      unitPrice,
    }: {
      receiptId: string;
      itemId: string;
      quantity: number;
      unitPrice: number;
    }) => {
      if (!(quantity > 0) || !(unitPrice >= 0)) throw new RangeError('Not a quantity or price.');
      getDb().transaction((tx) => {
        const byId = eq(walletReceiptItems.id, itemId);
        const item = tx.select().from(walletReceiptItems).where(byId).get();
        if (!item) return;
        const next = repriced(toStored(item), quantity, unitPrice);
        tx.update(walletReceiptItems)
          .set({ quantity: next.quantity, unitPrice: next.unitPrice, total: next.total })
          .where(byId)
          .run();
        publishReceipt(tx, 'receipt.updated', receiptId);
      });
    },
  );

/** Takes one line off a receipt; consumers hear the receipt again without it. */
export const useDeleteReceiptItem = () =>
  useInvalidating(({ receiptId, itemId }: { receiptId: string; itemId: string }) => {
    getDb().transaction((tx) => {
      tx.delete(walletReceiptItems).where(eq(walletReceiptItems.id, itemId)).run();
      publishReceipt(tx, 'receipt.updated', receiptId);
    });
  });

/** Puts the lines back as they are printed on the receipt, undoing every edit; false when the text has none. */
export const useRestoreReceiptItems = () =>
  useInvalidating((id: string): boolean =>
    getDb().transaction((tx) => {
      const receipt = loadReceipt(id, tx);
      const printed = journalItems((receipt?.journal ?? '').replace(/\r\n/g, '\n').split('\n'));
      if (!receipt || printed.length === 0) return false;
      tx.delete(walletReceiptItems).where(eq(walletReceiptItems.receiptId, id)).run();
      printed.map(toStoredItem).forEach((item, position) => {
        tx.insert(walletReceiptItems)
          .values({ id: newId(), receiptId: id, position, ...item })
          .run();
      });
      publishReceipt(tx, 'receipt.updated', id);
      return true;
    }),
  );

/** Deletes the receipt and hands it back (with its items) so the caller can offer Undo. */
export const useDeleteReceipt = () =>
  useInvalidating((id: string): Receipt | null =>
    getDb().transaction((tx) => {
      const snapshot = loadReceipt(id, tx);
      if (!snapshot) return null;
      tx.delete(walletReceiptItems).where(eq(walletReceiptItems.receiptId, id)).run();
      tx.delete(walletReceipts).where(eq(walletReceipts.id, id)).run();
      if (snapshot.status === 'ok') publishDeleted(tx, snapshot);
      return snapshot;
    }),
  );

/** Undo of a delete: the same rows come back, and consumers hear about the receipt again. */
export const useRestoreReceipt = () =>
  useInvalidating((snapshot: Receipt) => {
    const { items, ...row } = snapshot;
    getDb().transaction((tx) => {
      // Scanned again in the meantime: that copy stays, and this one's lines have no receipt.
      const taken = tx
        .select({ id: walletReceipts.id })
        .from(walletReceipts)
        .where(eq(walletReceipts.sourceKey, row.sourceKey))
        .get();
      if (taken) return;
      tx.insert(walletReceipts).values(row).run();
      for (const item of items) tx.insert(walletReceiptItems).values(item).run();
      publishReceipt(tx, 'receipt.scanned', row.id);
    });
    // Not put back: this copy is the only one left, so Undo is offered again.
  }, rememberDeletedReceipt);

/** Asks the tax office again about one Pending or Failed receipt (the "Try again" button). */
export function useRetryReceipt() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string): Promise<SyncResult> => syncReceipt(id),
    onSuccess: () => refreshReceipts(queryClient),
  });
}

/**
 * Receipts saved by a version that did not know proforma, copy and training receipts: they still
 * count as spending. Their printed header says what they are. The user decides (`useLeaveOut`):
 * leaving them out also removes their entries from Money.
 */
export const miscountedQuery = () =>
  queryOptions({
    queryKey: receiptKeys.miscounted(),
    queryFn: async (): Promise<string[]> => {
      const words = ['ПРЕДРАЧУН', 'КОПИЈА', 'ОБУКА', 'PREDRA', 'KOPIJA', 'OBUKA'];
      return getDb()
        .select({ id: walletReceipts.id, journal: walletReceipts.journal })
        .from(walletReceipts)
        .where(
          and(
            eq(walletReceipts.kind, 'normal'),
            or(...words.map((word) => like(walletReceipts.journal, `%${word}%`))),
          ),
        )
        .all()
        .filter(({ journal }) => !countsAsSpending(printedKind(journal ?? '') ?? 'normal'))
        .map(({ id }) => id);
    },
  });
export const useMiscounted = () => useQuery(miscountedQuery());

/** Marks receipts as what they were printed as, and tells other modules they are not purchases. */
export const useLeaveOut = () =>
  useInvalidating((ids: readonly string[]) => {
    getDb().transaction((tx) => {
      const rows = tx
        .select()
        .from(walletReceipts)
        .where(inArray(walletReceipts.id, [...ids]))
        .all();
      for (const row of rows) {
        const kind = printedKind(row.journal ?? '');
        if (kind === null || countsAsSpending(kind)) continue;
        tx.update(walletReceipts).set({ kind }).where(eq(walletReceipts.id, row.id)).run();
        if (row.status === 'ok') publishDeleted(tx, row);
      }
    });
  });

export type ExportResult = { count: number; folder: string } | null;

/**
 * The receipts of `filter` in one ZIP (QR code and text each, and lists for a spreadsheet), written
 * into a folder the user picks first. Resolves to null when they back out of the picker or cancel.
 */
export function useExportReceipts(filter: ReceiptFilter = allReceipts) {
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const stop = useRef<AbortController | null>(null);
  const mutation = useMutation({
    mutationFn: async (today: string): Promise<ExportResult> => {
      const folder = await pickZipFolder();
      if (!folder) return null;
      const controller = new AbortController();
      stop.current = controller;
      const db = getDb();
      const rows = filterReceipts(
        sortReceipts(
          db
            .select()
            .from(walletReceipts)
            .all()
            .map((r) => ({ ...r, items: [] })),
        ),
        filter,
        today,
      );
      const items = byReceipt(
        db.select().from(walletReceiptItems).orderBy(asc(walletReceiptItems.position)).all(),
      );
      const receipts = rows.map((r) => ({ ...r, items: items.get(r.id) ?? [] }));
      setProgress({ done: 0, total: receipts.length });
      try {
        const bytes = await receiptsZipAsync(receipts, {
          onProgress: setProgress,
          signal: controller.signal,
        });
        const name = receiptsZipName(today);
        return { count: receipts.length, folder: await saveZip(folder, name, bytes) };
      } catch (error) {
        if (error instanceof ExportCancelledError) return null;
        throw error;
      }
    },
    onSettled: () => setProgress(null),
  });
  return {
    mutate: mutation.mutate,
    mutateAsync: mutation.mutateAsync,
    isPending: mutation.isPending,
    progress,
    cancel: () => stop.current?.abort(),
  };
}
