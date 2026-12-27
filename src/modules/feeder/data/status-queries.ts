import { queryOptions, useQuery } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { feederKeys, refreshLocal } from './keys';
import { type LogRow, readLog } from './log';
import { type FeederStatus, readFeeder, storedStatus } from './status';
import { TuyaError } from './tuya-client';

export const statusQuery = () =>
  queryOptions({
    queryKey: feederKeys.status(),
    queryFn: async (): Promise<FeederStatus | null> => storedStatus(),
  });

/** What the feeder said last, from the phone's own database: Home never waits for the network. */
export const useFeederStatus = () => useQuery(statusQuery());

const logQuery = () =>
  queryOptions({
    queryKey: feederKeys.log(),
    queryFn: async (): Promise<LogRow[]> => readLog(),
  });

export const useFeederLog = () => useQuery(logQuery());

const subscribe = (listener: () => void) => {
  const subscription = AppState.addEventListener('change', listener);
  return () => subscription.remove();
};
const isActive = () =>
  AppState.currentState !== 'background' && AppState.currentState !== 'inactive';

/** Whether the user is looking at this screen. TanStack Query can't tell in React Native. */
export function useLooking(): boolean {
  const focused = useIsFocused();
  const active = useSyncExternalStore(subscribe, isActive, isActive);
  return focused && active;
}

const EVERY_MS = 30_000;

const readQuery = () =>
  queryOptions({
    queryKey: feederKeys.read(),
    queryFn: async ({ client }) => {
      try {
        return (await readFeeder()).readAt;
      } finally {
        await refreshLocal(client);
      }
    },
    networkMode: 'online',
    // The next one comes soon enough.
    retry: false,
    staleTime: EVERY_MS / 2,
    // A login that ended is not asked for over and over; opening the screen again tries once more.
    refetchInterval: ({ state }) =>
      state.error instanceof TuyaError && state.error.signIn ? false : EVERY_MS,
  });

/**
 * Asks the feeder while the user looks at the screen, and keeps the answer in the database, where
 * the screens read it. It has no data of its own but the time.
 */
export function useReadFeeder(connected: boolean) {
  const looking = useLooking();
  return useQuery({ ...readQuery(), enabled: connected && looking });
}
