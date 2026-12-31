// The to-dos and countdowns the reader shows. They live here, work without a connection, and are kept in
// step with the BOOX account, where the reader gets them from.
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { and, asc, desc, eq } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { newId } from '@/utils/ids';
import { isIsoDate } from '@/utils/iso-date';

import { accountScope, startListsOver } from './account-queries';
import { askBoox, booxUid } from './boox-client';
import { booksKeys } from './keys';
import { booksCountdowns, booksTodos } from './schema';
import { BooxError, type ListKind, readBatch, readRows } from '../domain/boox';
import {
  inBatches,
  isUnsent,
  lineKey,
  type LocalRow,
  LONGEST_TITLE,
  mergeLists,
} from '../domain/lists-sync';

export type { ListKind };
export type PiccoTodo = { id: string; title: string; done: boolean };
export type PiccoCountdown = { id: string; title: string; date: string };

const tables = { todos: booksTodos, countdowns: booksCountdowns } as const;

/** A row of either list, in one shape. */
type ListRow = LocalRow & { createdAt: string };

const rowsOf = (kind: ListKind): ListRow[] =>
  kind === 'todos'
    ? getDb()
        .select()
        .from(booksTodos)
        .all()
        .map((row) => ({ ...row, date: null }))
    : getDb()
        .select()
        .from(booksCountdowns)
        .all()
        .map((row) => ({ ...row, done: false }));

type Db = ReturnType<typeof getDb>;
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** Adds a row, or stores everything about it but the time it was made. */
function put(db: Db | Tx, kind: ListKind, { id, createdAt, done, date, ...row }: ListRow) {
  if (kind === 'todos') {
    db.insert(booksTodos)
      .values({ id, createdAt, ...row, done })
      .onConflictDoUpdate({ target: booksTodos.id, set: { ...row, done } })
      .run();
  } else if (date) {
    db.insert(booksCountdowns)
      .values({ id, createdAt, ...row, date })
      .onConflictDoUpdate({ target: booksCountdowns.id, set: { ...row, date } })
      .run();
  }
}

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
    queryFn: async (): Promise<boolean> => rowsOf(kind).some(isUnsent),
  });

export const useUnsent = (kind: ListKind) => useQuery(unsentQuery(kind));

function checked(title: string): string {
  const text = title.trim();
  if (!text) throw new Error('It needs a text.');
  if ([...text].length > LONGEST_TITLE) throw new Error('It is too long for the reader.');
  return text;
}

/** A change to one list, which every query of that list then reads again. */
function useListChange<T, R = void>(kind: ListKind, write: (input: T) => R) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: T) => write(input),
    onSettled: () => queryClient.invalidateQueries({ queryKey: booksKeys[kind]() }),
  });
}

/** Adds one, or changes the text of the one with `id`. */
export const useSaveTodo = () =>
  useListChange<{ id: string | null; title: string }>('todos', ({ id, title }) => {
    const text = checked(title);
    if (id) {
      getDb().update(booksTodos).set({ title: text }).where(eq(booksTodos.id, id)).run();
    } else {
      getDb()
        .insert(booksTodos)
        .values({ id: newId(), title: text, createdAt: new Date().toISOString() })
        .run();
    }
  });

export const useTickTodo = () =>
  useListChange<{ id: string; done: boolean }>('todos', ({ id, done }) => {
    getDb().update(booksTodos).set({ done }).where(eq(booksTodos.id, id)).run();
  });

export const useSaveCountdown = () =>
  useListChange<{ id: string | null; title: string; date: string }>(
    'countdowns',
    ({ id, title, date }) => {
      const values = { title: checked(title), date };
      if (!isIsoDate(date)) throw new Error('It needs a date.');
      if (id) {
        getDb().update(booksCountdowns).set(values).where(eq(booksCountdowns.id, id)).run();
      } else {
        getDb()
          .insert(booksCountdowns)
          .values({ id: newId(), ...values, createdAt: new Date().toISOString() })
          .run();
      }
    },
  );

/** Only marked: BOOX has to hear of it first. Gives the row, for Undo. */
export const useDeleteFromList = (kind: ListKind) =>
  useListChange<string, ListRow | null>(kind, (id) => {
    const table = tables[kind];
    const row = rowsOf(kind).find((one) => one.id === id) ?? null;
    getDb().update(table).set({ deleted: true }).where(eq(table.id, id)).run();
    return row;
  });

/** What a row becomes when BOOX has deleted the one it knew: a new one, under a new id. */
const asNew = () => ({ id: newId(), serverId: null, sent: null });

/** Undo. A sync may have been there first: then the row is gone, and comes back as a new one. */
export const useRestoreToList = (kind: ListKind) =>
  useListChange<ListRow>(kind, (row) => {
    const isHere = rowsOf(kind).some(({ id }) => id === row.id);
    put(getDb(), kind, { ...row, ...(isHere ? {} : asNew()), deleted: false });
  });

// ── In step with BOOX ───────────────────────────────────────────────────────────────────────────

/** What differs between the two lists. */
const servers = {
  todos: {
    path: '/api/v2/nano/todo',
    toBoox: ({ title, done }: ListRow) => ({ content: title, finished: done }),
  },
  countdowns: {
    path: '/api/v2/nano/countdownDay',
    toBoox: ({ title, date }: ListRow) => ({ title, date }),
  },
} as const;

/** Notes what BOOX has now. A change made while it was on its way still counts as unsent. */
function noteSent(kind: ListKind, row: ListRow, serverId: string) {
  const table = tables[kind];
  getDb()
    .update(table)
    .set({ serverId, sent: lineKey(row) })
    .where(eq(table.id, row.id))
    .run();
}

/** Stores what BOOX has, and gives the rows it still has to get. */
function takeOver(kind: ListKind, answer: unknown) {
  const table = tables[kind];
  const remote = readRows(answer, kind);
  // Read after the answer came, so nothing typed in the meantime is lost.
  const { take, forget, add, ...rest } = mergeLists(rowsOf(kind), remote);
  return getDb().transaction((tx) => {
    for (const { id, remote: row } of take) {
      put(tx, kind, {
        ...row.line,
        id: id ?? newId(),
        serverId: row.serverId,
        createdAt: row.createdAt ?? new Date().toISOString(),
        sent: lineKey(row.line),
        deleted: false,
      });
    }
    for (const id of forget) tx.delete(table).where(eq(table.id, id)).run();
    const fresh = add.map((row) => {
      if (row.serverId === null) return row;
      const renewed = asNew();
      tx.update(table).set(renewed).where(eq(table.id, row.id)).run();
      return { ...row, ...renewed };
    });
    return { ...rest, add: fresh };
  });
}

export async function syncList(kind: ListKind): Promise<void> {
  const { path, toBoox } = servers[kind];
  const table = tables[kind];
  // A restored backup may hold the list of another account, which knows none of these ids.
  const uid = await booxUid();
  if (uid) startListsOver(uid);
  const { remove, add, change } = takeOver(kind, await askBoox(path));

  const send = async (scene: string, list: object[]) =>
    readBatch(await askBoox(`${path}/batch`, { scene, list }));
  let missed = 0;
  for (const batch of inBatches(remove)) {
    const gone = await send(
      'delete',
      batch.map(({ serverId }) => ({ id: serverId })),
    );
    for (const { id, serverId } of batch) {
      if (!serverId || !gone.has(serverId)) {
        missed += 1;
        continue;
      }
      getDb()
        .delete(table)
        .where(and(eq(table.id, id), eq(table.deleted, true)))
        .run();
      // Still here when the user took it back while BOOX was deleting it.
      getDb().update(table).set(asNew()).where(eq(table.id, id)).run();
    }
  }
  for (const batch of inBatches(add)) {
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
  for (const batch of inBatches(change)) {
    const changed = await send(
      'update',
      batch.map((row) => ({ id: row.serverId, ...toBoox(row) })),
    );
    const known = new Set(changed.values());
    for (const row of batch) {
      if (row.serverId && known.has(row.serverId)) noteSent(kind, row, row.serverId);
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
    // Two at once would each add the same new rows, and the account must not change halfway.
    scope: accountScope,
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: booksKeys[kind]() }),
        queryClient.invalidateQueries({ queryKey: booksKeys.account() }),
      ]),
  });
}
