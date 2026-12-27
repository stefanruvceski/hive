import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asc, eq } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { newId } from '@/utils/ids';

import { feederKeys, refreshLocal } from './keys';
import { feederPrefs, feederPresets } from './schema';
import { readSettings, type Settings, type SettingsRow } from '../domain/settings';

export const storedSettings = (): Settings =>
  readSettings(getDb().select().from(feederPrefs).all());

export function writeSettings(changes: Partial<Settings>): void {
  const rows = Object.entries(changes).map(([key, value]) => ({ key, value }) as SettingsRow);
  getDb().transaction((tx) => {
    for (const { key, value } of rows) {
      // `null` is a value like any other here, but the column takes none.
      if (value === null) tx.delete(feederPrefs).where(eq(feederPrefs.key, key)).run();
      else {
        tx.insert(feederPrefs)
          .values({ key, value })
          .onConflictDoUpdate({ target: feederPrefs.key, set: { value } })
          .run();
      }
    }
  });
}

const settingsQuery = () =>
  queryOptions({
    queryKey: feederKeys.settings(),
    queryFn: async (): Promise<Settings> => storedSettings(),
  });

export const useFeederSettings = () => useQuery(settingsQuery());

export function useSetFeederSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (changes: Partial<Settings>) => writeSettings(changes),
    onSettled: () => refreshLocal(queryClient),
  });
}

export type Preset = typeof feederPresets.$inferSelect;

const presetsQuery = () =>
  queryOptions({
    queryKey: feederKeys.presets(),
    queryFn: async (): Promise<Preset[]> =>
      getDb().select().from(feederPresets).orderBy(asc(feederPresets.createdAt)).all(),
  });

export const usePresets = () => useQuery(presetsQuery());

/** Keeps a schedule under a name; the same name again replaces it. */
export function useSavePreset() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: Pick<Preset, 'name' | 'plan' | 'productId'>) => {
      const name = input.name.trim();
      if (name === '') throw new Error('A preset needs a name.');
      getDb().transaction((tx) => {
        tx.delete(feederPresets).where(eq(feederPresets.name, name)).run();
        tx.insert(feederPresets)
          .values({ ...input, name, id: newId(), createdAt: new Date().toISOString() })
          .run();
      });
    },
    onSettled: () => refreshLocal(queryClient),
  });
}

export function useDeletePreset() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      getDb().delete(feederPresets).where(eq(feederPresets.id, id)).run();
    },
    onSettled: () => refreshLocal(queryClient),
  });
}
