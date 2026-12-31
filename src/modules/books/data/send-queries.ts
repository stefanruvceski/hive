// Sending to the reader, over Wi-Fi or through BOOX's cloud. Nothing is ever sent twice by itself.
import {
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
  queryOptions,
} from '@tanstack/react-query';
import { and, eq, isNotNull } from 'drizzle-orm';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';

import { getDb } from '@/lib/db/client';
import {
  canReachReaders,
  findReaders,
  ReaderConnectionError,
  sendToReader,
} from '@/lib/local-reader';
import { newId } from '@/utils/ids';

import { readOpub } from './account-queries';
import { isTaken, pushFile } from './boox-client';
import { booksKeys } from './keys';
import { type Item, withReadyFile } from './ready-file';
import { booksPrefs, booksSends, type SendResult, type SendWay } from './schema';
import { BooxError } from '../domain/boox';

/** Readers that show their Transfer screen right now. Asked anew each time: an address can change. */
const readersQuery = () =>
  queryOptions({
    queryKey: booksKeys.readers(),
    queryFn: findReaders,
    enabled: canReachReaders(),
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });

export const useReaders = () => useQuery(readersQuery());

function note(itemId: string, way: SendWay, result: SendResult, pushId: string | null = null) {
  getDb()
    .insert(booksSends)
    .values({ id: newId(), itemId, way, result, pushId, at: new Date().toISOString() })
    .run();
}

const lastReaderQuery = () =>
  queryOptions({
    queryKey: booksKeys.lastReader(),
    queryFn: async (): Promise<string | null> =>
      getDb().select({ reader: booksPrefs.reader }).from(booksPrefs).get()?.reader || null,
  });

/** Address of the reader that last took something; null when none has. */
export const useLastReader = () => useQuery(lastReaderQuery());

function rememberReader(reader: string) {
  getDb()
    .insert(booksPrefs)
    .values({ id: 1, reader })
    .onConflictDoUpdate({ target: booksPrefs.id, set: { reader } })
    .run();
}

type Sending = {
  item: Item;
  signal: AbortSignal;
  /** 0 to 1, of what has left the phone. */
  onProgress: (sent: number) => void;
};

const AWAKE = 'books-send';
const sendingKey = [...booksKeys.all, 'sending'] as const;

/** True while anything is on its way, also after its screen was left. */
export const useIsSending = (): boolean => useIsMutating({ mutationKey: sendingKey }) > 0;

function useSending<T extends Sending>(send: (input: T) => Promise<void>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: sendingKey,
    // One at a time: the reader takes one connection.
    scope: { id: 'books-send' },
    mutationFn: async (input: T) => {
      // A phone that falls asleep drops the Wi-Fi halfway through a long book.
      await activateKeepAwakeAsync(AWAKE).catch(() => undefined);
      try {
        await send(input);
      } finally {
        await deactivateKeepAwake(AWAKE).catch(() => undefined);
      }
    },
    onSettled: (_data, _error, { item }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: booksKeys.sendsOf(item.id) }),
        queryClient.invalidateQueries({ queryKey: booksKeys.lastReader() }),
      ]),
  });
}

export const useSendOverWifi = () =>
  useSending<Sending & { host: string }>(({ item, host, signal, onProgress }) =>
    withReadyFile(
      item,
      async ({ file, name, type }) => {
        let sent = 0;
        const onSent = (part: number) => {
          sent = part;
          onProgress(part);
        };
        try {
          await sendToReader({ host, uri: file.uri, name, type, signal, onProgress: onSent });
          note(item.id, 'wifi', 'sent');
          rememberReader(host);
        } catch (error) {
          const kind = error instanceof ReaderConnectionError ? error.kind : null;
          // Stopped after all of it went out: the reader may be storing it.
          const mayBeThere = kind === 'no-answer' || (kind === 'canceled' && sent === 1);
          if (mayBeThere) note(item.id, 'wifi', 'unsure');
          throw error;
        }
      },
      signal,
    ),
  );

export function useSendThroughCloud() {
  const queryClient = useQueryClient();
  const sending = useSending<Sending>(({ item, signal, onProgress }) =>
    withReadyFile(
      item,
      async ({ file, name, extension }) => {
        try {
          const pushId = await pushFile({
            file,
            name,
            extension,
            opub: readOpub(),
            signal,
            onProgress,
          });
          note(item.id, 'cloud', 'waiting', pushId);
        } catch (error) {
          const mayBeThere = error instanceof BooxError && error.problem === 'unsure';
          if (mayBeThere) note(item.id, 'cloud', 'unsure');
          // A sign-in that ended is seen here first.
          void queryClient.invalidateQueries({ queryKey: booksKeys.account() });
          throw error;
        }
      },
      signal,
    ),
  );
  return sending;
}

const FOLLOW_EVERY_MS = 15_000;
/** Then the user can look again; a reader in a drawer may not fetch anything for weeks. */
const FOLLOW_TIMES = 20;

/** Asks BOOX about every send of the item that still waits, and notes the ones that were fetched. */
const followQuery = (itemId: string) =>
  queryOptions({
    queryKey: [...booksKeys.sendsOf(itemId), 'follow'],
    queryFn: async ({ signal, client }): Promise<boolean> => {
      const waiting = getDb()
        .select()
        .from(booksSends)
        .where(
          and(
            eq(booksSends.itemId, itemId),
            eq(booksSends.result, 'waiting'),
            isNotNull(booksSends.pushId),
          ),
        )
        .all();
      let changed = false;
      for (const { id, pushId } of waiting) {
        if (!pushId || !(await isTaken(pushId, signal))) continue;
        getDb().update(booksSends).set({ result: 'taken' }).where(eq(booksSends.id, id)).run();
        changed = true;
      }
      if (changed) {
        void client.invalidateQueries({ queryKey: booksKeys.sendsOf(itemId), exact: true });
      }
      return changed;
    },
    staleTime: 0,
    retry: false,
    refetchInterval: ({ state }) =>
      state.error || state.dataUpdateCount >= FOLLOW_TIMES ? false : FOLLOW_EVERY_MS,
  });

/** While a book waits in the cloud, looks now and then whether the reader has fetched it. */
export const useFollowCloud = (itemId: string, isWaiting: boolean) =>
  useQuery({ ...followQuery(itemId), enabled: isWaiting });
