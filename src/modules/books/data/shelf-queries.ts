// The shelf: what is on it, taking files in, and what the user changes about them.
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { desc, eq } from 'drizzle-orm';
import { File } from 'expo-file-system';

import { getDb } from '@/lib/db/client';
import { listSnapshots } from '@/lib/db/snapshots';
import { logAppError } from '@/lib/error-log';
import { rollback } from '@/lib/optimistic';
import { handedOverBook } from '@/utils/made-book';

import { deleteItemFiles, deleteStrays, itemFile, keptNames, shareItemFile, takeIn } from './files';
import { booksKeys } from './keys';
import { booksItems, booksSends, type ReadingState } from './schema';
import { sharedFiles } from './shared-files';
import { readerName } from '../domain/formats';
import { BookError, type BookProblem } from '../domain/problems';

type Row = typeof booksItems.$inferSelect;
export type BookItem = Omit<Row, 'digest'> & {
  /** False after a restore on another phone: a backup has no files. */
  hasFile: boolean;
  coverUri: string | null;
};

const itemsQuery = () =>
  queryOptions({
    queryKey: booksKeys.items(),
    queryFn: async (): Promise<BookItem[]> => {
      const kept = keptNames();
      return getDb()
        .select()
        .from(booksItems)
        .orderBy(desc(booksItems.addedAt))
        .all()
        .map(({ digest: _digest, ...row }) => ({
          ...row,
          hasFile: kept.has(row.file),
          coverUri: row.cover && kept.has(row.cover) ? itemFile(row.cover).uri : null,
        }));
    },
  });

export const useShelf = () => useQuery(itemsQuery());

const itemIn = (id: string) => (items: BookItem[]) => items.find((item) => item.id === id) ?? null;

/** One item, out of the same list; null when it is gone. */
export const useBookItem = (id: string) => useQuery({ ...itemsQuery(), select: itemIn(id) });

export type Added = {
  /** New on the shelf. */
  added: { id: string; title: string }[];
  /** Were there already. */
  already: string[];
  /** Could not be taken, and why. */
  refused: { name: string; problem: BookProblem }[];
};

const known = (digest: string): { id: string; file: string } | null =>
  getDb()
    .select({ id: booksItems.id, file: booksItems.file })
    .from(booksItems)
    .where(eq(booksItems.digest, digest))
    .get() ?? null;

/** Puts one file on the shelf. The row comes last: a file without one is swept away later. */
export async function putOnShelf(
  file: File,
  about?: { title: string; author: string },
): Promise<{ id: string; title: string; isNew: boolean }> {
  const result = await takeIn(file, known);
  if ('already' in result) return { id: result.already, title: '', isNew: false };
  const { added } = result;
  const { file: kept, cover } = added;
  const row = getDb()
    .insert(booksItems)
    .values({
      ...added,
      // A shop knows the title better than some files do.
      title: about?.title || added.title,
      author: about?.author || added.author,
      addedAt: new Date().toISOString(),
    })
    // It was here without its file: what the user made of it stays.
    .onConflictDoUpdate({ target: booksItems.digest, set: { file: kept, cover } })
    .returning({ id: booksItems.id, title: booksItems.title })
    .get();
  return { ...row, isNew: true };
}

/** One after another: each may hold a whole book in memory. */
async function putAll(files: readonly File[]): Promise<Added> {
  const result: Added = { added: [], already: [], refused: [] };
  for (const file of files) {
    try {
      const { id, title, isNew } = await putOnShelf(file);
      if (isNew) result.added.push({ id, title });
      else result.already.push(id);
    } catch (error) {
      // One that can't be opened, like a file that is only in some cloud, must not stop the others.
      const problem = error instanceof BookError ? error.problem : 'unread';
      if (problem === 'unread') logAppError('books-add', error);
      result.refused.push({ name: file.name, problem });
    }
  }
  return result;
}

/** Any type: a phone knows few of these by name, and Hive looks into the file anyway. */
const ANY = '*/*';

function useAdding<T>(pick: (input: T) => Promise<readonly File[] | null>) {
  const queryClient = useQueryClient();
  return useMutation({
    /** Null when the user picked nothing. */
    mutationFn: async (input: T): Promise<Added | null> => {
      const files = await pick(input);
      return files && putAll(files);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: booksKeys.items() }),
  });
}

export const useAddFiles = () =>
  useAdding<void>(async () => {
    const picked = await File.pickFileAsync({ mimeTypes: ANY, multipleFiles: true });
    return picked.canceled ? null : picked.result;
  });

/** What another app shared, or a book Hive made; null when that is no longer there. */
export const useAddShared = () =>
  useAdding<string>(async (share) => {
    const made = handedOverBook(share);
    const uris = made === null ? sharedFiles(share) : [made];
    return uris?.map((uri) => new File(uri)) ?? null;
  });

export type BookDetails = { id: string; title: string; author: string };

export function useSaveDetails() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, title, author }: BookDetails) => {
      const name = title.trim();
      if (!name) throw new Error('A book needs a title.');
      getDb()
        .update(booksItems)
        .set({ title: name, author: author.trim() })
        .where(eq(booksItems.id, id))
        .run();
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: booksKeys.items() }),
  });
}

const stateKey = [...booksKeys.items(), 'state'] as const;

export function useSetState() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: stateKey,
    mutationFn: async ({ id, state }: { id: string; state: ReadingState }) => {
      const finishedAt = state === 'finished' ? new Date().toISOString() : null;
      getDb().update(booksItems).set({ state, finishedAt }).where(eq(booksItems.id, id)).run();
    },
    onMutate: async ({ id, state }) => {
      const { queryKey } = itemsQuery();
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData(queryKey);
      queryClient.setQueryData(queryKey, (items) =>
        items?.map((item) => (item.id === id ? { ...item, state } : item)),
      );
      return { previous };
    },
    onError: (_error, _variables, context) =>
      rollback(queryClient, itemsQuery().queryKey, stateKey, context?.previous),
    onSettled: () => queryClient.invalidateQueries({ queryKey: booksKeys.items() }),
  });
}

/** Off the shelf, with its file. What is on the reader stays there. */
export function useDeleteItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const row = getDb().select().from(booksItems).where(eq(booksItems.id, id)).get();
      if (!row) return;
      getDb().delete(booksItems).where(eq(booksItems.id, id)).run();
      deleteItemFiles([row.file, row.cover]);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: booksKeys.items() }),
  });
}

export type BookSend = typeof booksSends.$inferSelect;

/** The last few times it was sent, the newest first. */
const sendsQuery = (itemId: string) =>
  queryOptions({
    queryKey: booksKeys.sendsOf(itemId),
    queryFn: async (): Promise<BookSend[]> =>
      getDb()
        .select()
        .from(booksSends)
        .where(eq(booksSends.itemId, itemId))
        .orderBy(desc(booksSends.at))
        .limit(5)
        .all(),
  });

export const useSends = (itemId: string) => useQuery(sendsQuery(itemId));

/** How long after a restore the user may still undo it and find every book where it was. */
const UNDO_MS = 14 * 24 * 60 * 60_000;

/** Deletes files that nothing on the shelf points at. Runs long after the start (startup-sync). */
export function tidyBooks(now = Date.now()): void {
  const canUndo = listSnapshots().some(
    ({ kind, madeAt }) => kind === 'before-restore' && now - madeAt < UNDO_MS,
  );
  if (canUndo) return;
  const rows = getDb()
    .select({ file: booksItems.file, cover: booksItems.cover })
    .from(booksItems)
    .all();
  deleteStrays(new Set(rows.flatMap(({ file, cover }) => (cover ? [file, cover] : [file]))), now);
}

/** Opens the phone's share menu with the file itself. */
export const useShareItem = () =>
  useMutation({
    mutationFn: ({ file, title, author, format }: BookItem) =>
      shareItemFile(file, readerName(title, author, format)),
  });
