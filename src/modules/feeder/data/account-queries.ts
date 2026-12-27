// Connecting: the login itself stays in tuya-client.ts and the keychain. Screens learn only how far
// it is.
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getDb } from '@/lib/db/client';

import { feederKeys, refreshLocal } from './keys';
import { feederOverrides } from './schema';
import { forgetStatus, readFeeder } from './status';
import { useLooking } from './status-queries';
import {
  accountState,
  type AccountState,
  checkLogin,
  chooseFeeder,
  findFeeders,
  type LoginState,
  signOut,
  startLogin,
} from './tuya-client';

const accountQuery = () =>
  queryOptions({
    queryKey: feederKeys.account(),
    queryFn: (): Promise<AccountState> => accountState(),
  });

export const useFeederAccount = () => useQuery(accountQuery());

export { stopLogin } from './tuya-client';

/** Resolves with the text of the QR code. */
export const useStartLogin = () =>
  useMutation({
    mutationFn: (userCode: string) => startLogin(userCode),
    // The codes must not stay behind in the mutation cache.
    gcTime: 0,
  });

const POLL_MS = 3000;

const loginQuery = (attempt: number) =>
  queryOptions({
    queryKey: feederKeys.login(attempt),
    queryFn: async ({ client }): Promise<LoginState> => {
      const state = await checkLogin();
      if (state === 'done') await client.invalidateQueries({ queryKey: feederKeys.account() });
      return state;
    },
    networkMode: 'online',
    retry: false,
    gcTime: 0,
    staleTime: 0,
    refetchInterval: ({ state }) =>
      state.data === 'done' || state.data === 'expired' ? false : POLL_MS,
  });

/** Asks every few seconds whether the user confirmed the sign-in in the Tuya app. */
export function useLoginState(attempt: number) {
  const looking = useLooking();
  return useQuery({ ...loginQuery(attempt), enabled: looking });
}

const foundQuery = () =>
  queryOptions({
    queryKey: feederKeys.found(),
    queryFn: () => findFeeders(),
    networkMode: 'online',
    retry: false,
    staleTime: 0,
  });

export const useFoundFeeders = (enabled: boolean) => useQuery({ ...foundQuery(), enabled });

/** Keeps the feeder and reads it for the first time. */
export function useChooseFeeder() {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: async (place: number) => {
      await chooseFeeder(place);
      forgetStatus();
      await readFeeder();
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: feederKeys.all }),
  });
}

/** Forgets the login and what the feeder said. History, presets and settings stay. */
export function useSignOutOfTuya() {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: async () => {
      await signOut();
      forgetStatus();
      getDb().delete(feederOverrides).run();
    },
    onSettled: async () => {
      await refreshLocal(queryClient);
      await queryClient.invalidateQueries({ queryKey: feederKeys.account() });
    },
  });
}
