import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { showSnackbar } from '@/components/ui/snackbar';
import { deleteAllData } from '@/lib/db/wipe';
import { logAppError } from '@/lib/error-log';
import { storageUsed } from '@/lib/storage';

import { askOwner } from './ask-owner';
import { afterPaint } from './backup-files';

export const storageKeys = { all: ['storage-used'] as const };

const storageQuery = () =>
  queryOptions({
    queryKey: storageKeys.all,
    queryFn: async () => storageUsed(),
    // Changes with everything the user does, and no write tells this query.
    staleTime: 0,
  });

/** How much Hive keeps on the phone. */
export const useStorageUsed = () => useQuery(storageQuery());

/** "Delete All Data": two questions, then everything goes and Hive starts as on the first day. */
export function useDeleteAllData(lockedApps: readonly string[]) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);

  const deleteNow = async () => {
    setBusy(true);
    let deleted = true;
    try {
      await afterPaint();
      await deleteAllData();
    } catch (error) {
      deleted = false;
      logAppError('delete-all', error);
    }
    // Screens that are not open forget what they showed; the open ones read again.
    queryClient.removeQueries({ type: 'inactive' });
    await queryClient.invalidateQueries();
    setBusy(false);
    if (deleted) router.dismissTo('/');
    showSnackbar(
      deleted
        ? { message: 'Everything was deleted.' }
        : { message: "Couldn't delete everything. Please try again.", tone: 'error' },
    );
  };

  const askTwice = () =>
    Alert.alert(
      'Delete all data?',
      'Health, Habits, Money, Wallet, Split, the Home layout, settings, saved keys and the copies on this phone go. Backups in your own folder stay.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Continue',
          style: 'destructive',
          onPress: () =>
            Alert.alert(
              'Are you sure?',
              'This can’t be undone. Without a backup in your own folder everything is lost.',
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Delete Everything',
                  style: 'destructive',
                  onPress: () => void deleteNow(),
                },
              ],
            ),
        },
      ],
    );

  const start = async () => {
    if (await askOwner(lockedApps, 'Delete all data')) askTwice();
  };
  return { busy, start: () => void start() };
}
