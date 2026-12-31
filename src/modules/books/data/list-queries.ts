// The to-dos and countdowns the reader shows. They live here, work without a connection, and are kept in
// step with the BOOX account, where the reader gets them from.
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asc, desc, eq, ne, or, sql } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { newId } from '@/utils/ids';
import { isIsoDate } from '@/utils/iso-date';

import { askBoox } from './boox-client';
import { booksKeys } from './keys';
import { booksCountdowns, booksTodos } from './schema';
import { BooxError, readBatch, readRows, type RemoteRow } from '../domain/boox';
import { inBatches, LONGEST_TITLE, mergeLists } from '../domain/lists-sync';

export type ListKind = 'todos' | 'countdowns';
export type PiccoTodo = { id: string; title: string; done: boolean };
export type PiccoCountdown = { id: string; title: string; date: string };

const tables = { todos: booksTodos, countdowns: booksCountdowns } as const;

const todosQuery = () =>
  queryOptions({
    queryKey: booksKeys.todos(),
    queryFn: async (): Promise<PiccoTodo[]> =>
      getDb()
        .select({ id: booksTodos.id, title: booksTodos.title, done: booksTodos.done })
        .from(booksTodos)
        .where(eq(booksTodos.deleted, false))
        // The reader's own order: what is left to do first, then the newest.
        .orderBy(asc(booksTodos.done), desc(booksTodos.createdAt))
        .all(),
  });

const countdownsQuery = () =>
  queryOptions({
    queryKey: booksKeys.countdowns(),
    queryFn: async (): Promise<PiccoCountdown[]> =>
      getDb()
        .select({
          id: booksCountdowns.id,
          title: booksCountdowns.title,
          date: booksCountdowns.date,
        })
        .from(booksCountdowns)
        .where(eq(booksCountdowns.deleted, false))
        .orderBy(asc(booksCountdowns.date))
        .all(),
  });

export const useTodos = () => useQuery(todosQuery());
export const useCountdowns = () => useQuery(countdownsQuery());

const unsentKey = (kind: ListKind) => [...booksKeys[kind](), 'unsent'] as const;

/** Whether something here is not at BOOX yet. */
const unsentQuery = (kind: ListKind) =>
  queryOptions({
    queryKey: unsentKey(kind),
    queryFn: async (): Promise<boolean> => {
      const table = tables[kind];
      const row = getDb()
        .select({ id: table.id })
        .from(table)
        .where(
          or(
            sql`${table.syncedAt} IS NULL`,
            ne(table.syncedAt, table.updatedAt),
            eq(table.deleted, true),
          ),
        )
        .limit(1)
        .get();
      return row !== undefined;
    },
  });

export const useUnsent = (kind: ListKind) => useQuery(unsentQuery(kind));

function checked(title: string): string {
  const text = title.trim();
  if (!text) throw new Error('It needs a text.');
  if ([...text].length > LONGEST_TITLE) throw new Error('It is too long for the reader.');
  return text;
}

/** A change to one list, which every query of that list then reads again. */
function useListChange<T>(kind: ListKind, write: (input: T, now: string) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: T) => write(input, new Date().toISOString()),
    onSettled: () => queryClient.invalidateQueries({ queryKey: booksKeys[kind]() }),
  });
}

/** Adds one, or changes the text of the one with `id`. */
export const useSaveTodo = () =>
  useListChange<{ id: string | null; title: string }>('todos', ({ id, title }, now) => {
    const text = checked(title);
    if (id) {
      getDb()
        .update(booksTodos)
        .set({ title: text, updatedAt: now })
        .where(eq(booksTodos.id, id))
        .run();
    } else {
      getDb()
        .insert(booksTodos)
        .values({ id: newId(), title: text, createdAt: now, updatedAt: now })
        .run();
    }
  });

export const useTickTodo = () =>
  useListChange<{ id: string; done: boolean }>('todos', ({ id, done }, now) => {
    getDb().update(booksTodos).set({ done, updatedAt: now }).where(eq(booksTodos.id, id)).run();
  });

export const useSaveCountdown = () =>
  useListChange<{ id: string | null; title: string; date: string }>(
    'countdowns',
    ({ id, title, date }, now) => {
      const values = { title: checked(title), date, updatedAt: now };
      if (!isIsoDate(date)) throw new Error('It needs a date.');
      if (id) {
        getDb().update(booksCountdowns).set(values).where(eq(booksCountdowns.id, id)).run();
      } else {
        getDb()
          .insert(booksCountdowns)
          .values({ id: newId(), ...values, createdAt: now })
          .run();
      }
    },
  );

/** Only marked: BOOX has to hear of it first. */
export const useDeleteFromList = (kind: ListKind) =>
  useListChange<string>(kind, (id, now) => {
    const table = tables[kind];
    getDb().update(table).set({ deleted: true, updatedAt: now }).where(eq(table.id, id)).run();
  });

export const useRestoreToList = (kind: ListKind) =>
  useListChange<string>(kind, (id, now) => {
    const table = tables[kind];
    getDb().update(table).set({ deleted: false, updatedAt: now }).where(eq(table.id, id)).run();
  });

// ── In step with BOOX ───────────────────────────────────────────────────────────────────────────

type Local = {
  id: string;
  serverId: string | null;
  title: string;
  updatedAt: string;
  syncedAt: string | null;
  deleted: boolean;
  done?: boolean;
  date?: string;
};

/** What differs between the two lists. */
const servers = {
  todos: {
    path: '/api/v2/nano/todo',
    rows: (): Local[] => getDb().select().from(booksTodos).all(),
    toBoox: ({ title, done }: Local) => ({ content: title, finished: done === true }),
  },
  countdowns: {
    path: '/api/v2/nano/countdownDay',
    rows: (): Local[] => getDb().select().from(booksCountdowns).all(),
    toBoox: ({ title, date }: Local) => ({ title, date }),
  },
} as const;

type Tx = Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0];

/** Stores a row as BOOX has it. */
function take(tx: Tx, kind: ListKind, id: string | null, remote: RemoteRow) {
  const { serverId, title, updatedAt, createdAt, done, date } = remote;
  const row = { serverId, title, updatedAt, syncedAt: updatedAt, deleted: false };
  const add = { id: id ?? newId(), createdAt };
  if (kind === 'todos') {
    tx.insert(booksTodos)
      .values({ ...add, ...row, done })
      .onConflictDoUpdate({ target: booksTodos.id, set: { ...row, done } })
      .run();
  } else if (date) {
    tx.insert(booksCountdowns)
      .values({ ...add, ...row, date })
      .onConflictDoUpdate({ target: booksCountdowns.id, set: { ...row, date } })
      .run();
  }
}

/** Notes that BOOX has what was sent; a change made in the meantime still counts as unsent. */
function noteSent(kind: ListKind, { id, updatedAt }: Local, serverId: string) {
  const table = tables[kind];
  getDb().update(table).set({ serverId, syncedAt: updatedAt }).where(eq(table.id, id)).run();
}

export async function syncList(kind: ListKind): Promise<void> {
  const { path, rows, toBoox } = servers[kind];
  const table = tables[kind];
  const remote = readRows(await askBoox(path));
  // Read after the answer came, so nothing typed in the meantime is lost.
  const merge = mergeLists(rows(), remote);
  getDb().transaction((tx) => {
    for (const { id, remote: row } of merge.take) take(tx, kind, id, row);
    for (const id of merge.forget) tx.delete(table).where(eq(table.id, id)).run();
  });

  const send = async (scene: string, list: object[]) =>
    readBatch(await askBoox(`${path}/batch`, { scene, list }));
  let missed = 0;
  for (const batch of inBatches(merge.remove)) {
    const gone = await send(
      'delete',
      batch.map(({ serverId }) => ({ id: serverId })),
    );
    for (const { id, serverId } of batch) {
      if (serverId && gone.has(serverId)) getDb().delete(table).where(eq(table.id, id)).run();
      else missed += 1;
    }
  }
  for (const batch of inBatches(merge.add)) {
    const added = await send(
      'add',
      batch.map((row) => ({ customId: row.id, ...toBoox(row) })),
    );
    for (const row of batch) {
      const serverId = added.get(row.id);
      if (serverId) noteSent(kind, row, serverId);
      else missed += 1;
    }
  }
  for (const batch of inBatches(merge.change)) {
    const changed = await send(
      'update',
      batch.map((row) => ({ id: row.serverId, ...toBoox(row) })),
    );
    for (const row of batch) {
      if (!row.serverId) continue;
      if ([...changed.values()].includes(row.serverId)) noteSent(kind, row, row.serverId);
      else missed += 1;
    }
  }
  // They stay unsent and go again with the next sync.
  if (missed > 0) throw new BooxError('changed');
}

export function useSyncList(kind: ListKind) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => syncList(kind),
    // Two at once would each add the same new rows.
    scope: { id: `books-${kind}` },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: booksKeys[kind]() }),
        queryClient.invalidateQueries({ queryKey: booksKeys.account() }),
      ]),
  });
}
