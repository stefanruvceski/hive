// The accounts and keys the user connected. Screens learn what is there, never the keys.
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getDb } from '@/lib/db/client';
import { readSecret, type SecretName, writeSecret } from '@/lib/secrets';

import { fetchCoachModels } from './coach-client';
import { garminAccount, signOutOfGarmin } from './garmin-client';
import { checkPersonalKey } from './garmin-personal';
import { forgetSyncs } from './health-queries';
import { checkIntervalsKey } from './intervals-client';
import { healthKeys } from './keys';
import { healthPrefs } from './schema';

export type Accounts = {
  intervals: boolean;
  garminPersonal: boolean;
  coach: boolean;
  /** The e-mail of the Garmin sign-in. */
  garmin: string | null;
};

const accountsQuery = () =>
  queryOptions({
    queryKey: healthKeys.accounts(),
    queryFn: async (): Promise<Accounts> => {
      const [intervals, personal, coach, garmin] = await Promise.all([
        readSecret('health.intervals'),
        readSecret('health.garmin-personal'),
        readSecret('health.coach'),
        garminAccount(),
      ]);
      return { intervals: !!intervals, garminPersonal: !!personal, coach: !!coach, garmin };
    },
  });

/** What is connected, never the keys themselves. */
export const useAccounts = () => useQuery(accountsQuery());

export type KeyName = 'intervals' | 'garminPersonal' | 'coach';

const secretOf: Record<KeyName, SecretName> = {
  intervals: 'health.intervals',
  garminPersonal: 'health.garmin-personal',
  coach: 'health.coach',
};

/** Checks a key with its service and only then keeps it; an empty key disconnects. */
export function useSaveKey() {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: async ({
      name,
      key,
      athlete = '',
    }: {
      name: KeyName;
      key: string;
      athlete?: string;
    }) => {
      const value = key.trim();
      if (value === '') {
        await writeSecret(secretOf[name], null);
        forgetSyncs(name === 'intervals' ? ['intervals'] : ['garmin']);
        return;
      }
      if (name === 'intervals') await checkIntervalsKey(value, athlete);
      else if (name === 'coach') await fetchCoachModels(value);
      else await checkPersonalKey(value);
      await writeSecret(secretOf[name], value);
      if (name !== 'intervals') return;
      const row = { key: 'intervalsAthlete', value: athlete.trim() };
      getDb()
        .insert(healthPrefs)
        .values(row)
        .onConflictDoUpdate({ target: healthPrefs.key, set: row })
        .run();
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: healthKeys.all }),
  });
}

export function useSignOutOfGarmin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: signOutOfGarmin,
    onSettled: () => queryClient.invalidateQueries({ queryKey: healthKeys.accounts() }),
  });
}

export function useRefreshAccounts() {
  const queryClient = useQueryClient();
  return () => void queryClient.invalidateQueries({ queryKey: healthKeys.accounts() });
}

const coachModelsQuery = () =>
  queryOptions({
    queryKey: [...healthKeys.accounts(), 'models'] as const,
    queryFn: () => fetchCoachModels(),
    networkMode: 'always',
    retry: false,
  });

export const useCoachModels = (enabled: boolean) => useQuery({ ...coachModelsQuery(), enabled });
