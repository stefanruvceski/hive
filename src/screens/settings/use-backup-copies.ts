import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert } from 'react-native';

import { useFormatDate } from '@/hooks/use-format-date';
import { listSnapshots, type Snapshot } from '@/lib/db/snapshots';
import { restoreSnapshot } from '@/lib/db/upgrade';
import { logAppError } from '@/lib/error-log';
import { toIsoDate } from '@/utils/format-date';

import { afterPaint } from './backup-files';

export const copyKeys = { all: ['backup-copies'] as const };

const copiesQuery = () =>
  queryOptions({ queryKey: copyKeys.all, queryFn: async () => listSnapshots() });

/** A moment as `YYYY-MM-DDTHH:mm`, the shape `useFormatDate` writes in the user's format. */
export function localMinute(at: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${toIsoDate(at)}T${pad(at.getHours())}:${pad(at.getMinutes())}`;
}

/**
 * Shows the rows as busy while `work` runs; `failed` gets the error. Outside the hooks because React
 * Compiler can't compile a `finally`.
 */
export async function whileBusy(
  setBusy: (busy: boolean) => void,
  work: () => void | Promise<void>,
  failed: (error: unknown) => void,
): Promise<void> {
  setBusy(true);
  try {
    // The row turns grey before work that blocks the JS thread.
    await afterPaint();
    await work();
  } catch (error) {
    failed(error);
  } finally {
    setBusy(false);
  }
}

export type CopyMessages = {
  setBusy: (busy: boolean) => void;
  done: (text: string) => void;
  fail: (text: string) => void;
};

/**
 * The copies Hive keeps on the phone (one a day, one before an update, one before a restore) and
 * putting one back. Every return makes a copy of what it replaces, so it can be undone as well.
 */
export function useBackupCopies({ setBusy, done, fail }: CopyMessages) {
  const queryClient = useQueryClient();
  const formatDate = useFormatDate();
  const { data } = useQuery(copiesQuery());
  const copies = data ?? [];
  const undoCopy = copies.find((copy) => copy.kind === 'before-restore') ?? null;

  const putBack = async (copy: Snapshot, message: string) => {
    await whileBusy(
      setBusy,
      async () => {
        await restoreSnapshot(copy.name);
        done(message);
      },
      (error) => {
        logAppError('restore-copy', error);
        fail("Couldn't put that copy back. Nothing was changed.");
      },
    );
    void queryClient.invalidateQueries();
  };

  const confirm = (copy: Snapshot, title: string, action: string, message: string) => {
    const made = formatDate(localMinute(new Date(copy.madeAt)));
    Alert.alert(
      title,
      `Everything in Hive, settings included, goes back to how it was on ${made}. What you have now is copied first, so you can return to it.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: action, style: 'destructive', onPress: () => void putBack(copy, message) },
      ],
    );
  };

  return {
    copies,
    canUndoRestore: undoCopy !== null,
    undoRestore: () => {
      if (undoCopy) confirm(undoCopy, 'Undo the last restore?', 'Undo Restore', 'Restore undone.');
    },
    restoreCopy: (copy: Snapshot) =>
      confirm(copy, 'Go back to this copy?', 'Go Back', 'Your apps are back at that copy.'),
  };
}
