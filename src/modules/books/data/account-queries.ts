// The BOOX account and what goes with it. Screens learn whose it is, never the token.
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getDb } from '@/lib/db/client';

import { askBoox, booxAccount, connectBoox, disconnectBoox, pushPage } from './boox-client';
import { booksKeys } from './keys';
import { booksCountdowns, booksPrefs, booksTodos } from './schema';
import { type BooxDevice, readDevices } from '../domain/boox';

export const accountQuery = () =>
  queryOptions({ queryKey: booksKeys.account(), queryFn: booxAccount });

/** The email of the connected account; null when there is none. */
export const useBooxAccount = () => useQuery(accountQuery());

const devicesQuery = () =>
  queryOptions({
    queryKey: booksKeys.devices(),
    queryFn: async ({ signal }): Promise<BooxDevice[]> =>
      readDevices(await askBoox('/api/v2/nano/users/devices', undefined, signal)),
    staleTime: 5 * 60_000,
  });

/** The readers of the account. */
export const useDevices = (enabled: boolean) => useQuery({ ...devicesQuery(), enabled });

/** What must never run at the same time: a sync of a list, and changing the account. */
export const accountScope = { id: 'books-account' };

/**
 * When the lists were in step with another account, which knows them by other ids, every row counts as
 * new for this one. Without this the first sync would take them all for deleted.
 */
export function startListsOver(account: string) {
  getDb().transaction((tx) => {
    const { account: before } =
      tx.select({ account: booksPrefs.account }).from(booksPrefs).get() ?? {};
    if (before === account) return;
    tx.insert(booksPrefs)
      .values({ id: 1, account })
      .onConflictDoUpdate({ target: booksPrefs.id, set: { account } })
      .run();
    tx.update(booksTodos).set({ serverId: null, sent: null }).run();
    tx.update(booksCountdowns).set({ serverId: null, sent: null }).run();
  });
}

export function useConnectBoox() {
  const queryClient = useQueryClient();
  return useMutation({
    // The code must not stay behind in the mutation cache.
    gcTime: 0,
    scope: accountScope,
    mutationFn: async ({ email, code }: { email: string; code: string }) =>
      startListsOver(await connectBoox(email.trim(), code.trim())),
    onSettled: () => queryClient.invalidateQueries({ queryKey: booksKeys.all }),
  });
}

export function useDisconnectBoox() {
  const queryClient = useQueryClient();
  return useMutation({
    scope: accountScope,
    mutationFn: disconnectBoox,
    onSettled: () => {
      queryClient.removeQueries({ queryKey: booksKeys.devices() });
      return queryClient.invalidateQueries({ queryKey: booksKeys.account() });
    },
  });
}

export const readOpub = (): boolean =>
  getDb().select({ opub: booksPrefs.opub }).from(booksPrefs).get()?.opub ?? true;

const opubQuery = () =>
  queryOptions({ queryKey: booksKeys.prefs(), queryFn: async () => readOpub() });

export const useOpub = () => useQuery(opubQuery());

export function useSetOpub() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (opub: boolean) => {
      getDb()
        .insert(booksPrefs)
        .values({ id: 1, opub })
        .onConflictDoUpdate({ target: booksPrefs.id, set: { opub } })
        .run();
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: booksKeys.prefs() }),
  });
}

/** Sends an article from the web to the reader. */
export function useSendPage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: pushPage,
    // A sign-in that ended is seen here first.
    onError: () => queryClient.invalidateQueries({ queryKey: booksKeys.account() }),
  });
}
