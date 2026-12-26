import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert, Platform } from 'react-native';

import { useSetAppSetting } from '@/hooks/use-app-settings';
import { useFormatDate } from '@/hooks/use-format-date';
import {
  type AppBackup,
  appBackupText,
  backupRowCount,
  openAppBackup,
} from '@/lib/backup/app-backup';
import { readAppBackup, replaceFromBackup } from '@/lib/backup/db';
import { nativeDigest } from '@/lib/backup/digest';
import { schemaVersion } from '@/lib/db/schema-version';
import { pruneSnapshots, takeSnapshot } from '@/lib/db/snapshots';
import { logAppError } from '@/lib/error-log';
import { appsLeftEmpty } from '@/modules/backup-gaps';
import { backupTables, tablesInEveryBackup } from '@/modules/backup-tables';
import { republishReceipts } from '@/modules/wallet/data/republish';

import {
  canOpenFolder,
  pickBackupFolder,
  pickBackupText,
  readLatestFromFolder,
  shareBackup,
  writeBackupToFolder,
} from './backup-files';
import { localMinute, useBackupCopies, whileBusy } from './use-backup-copies';

export type BackupStatus = { kind: 'done' | 'error'; text: string } | null;

const backupText = (now: Date) => appBackupText(readAppBackup(backupTables, now), nativeDigest);

/** Whether choosing the folder again may help: iOS forgets access to it when the app closes. */
const needsFolderAgain = (folder: string) => Platform.OS === 'ios' || !canOpenFolder(folder);

/**
 * What the Backup rows do. Nothing leaves the phone by itself: a backup is written to the folder the
 * user chose, or handed to the share sheet; a restore replaces the apps' data after a confirmation,
 * and what it replaces is copied first.
 */
export function useBackup(folder: string | null) {
  const queryClient = useQueryClient();
  const formatDate = useFormatDate();
  const save = useSetAppSetting();
  const [status, setStatus] = useState<BackupStatus>(null);
  const [busy, setBusy] = useState(false);

  const done = (text: string) => setStatus({ kind: 'done', text });
  const fail = (text: string) => setStatus({ kind: 'error', text });
  const copies = useBackupCopies({ setBusy, done, fail });

  const chooseFolder = async () => {
    setStatus(null);
    const picked = await pickBackupFolder();
    if (picked) save.mutate({ key: 'backupFolder', value: picked.uri });
    return picked?.uri ?? null;
  };

  /**
   * Runs `work` on the saved folder. When the phone no longer lets Hive into it, asks for the folder
   * once more and goes on with the one chosen; rejects when that does not help either.
   */
  const inFolder = async <T>(uri: string, work: (uri: string) => Promise<T>): Promise<T> => {
    try {
      return await work(uri);
    } catch (error) {
      logAppError('backup-folder', error);
      if (!needsFolderAgain(uri)) throw error;
      fail('Hive can no longer open your backup folder. Choose it again to continue.');
      const again = await pickBackupFolder();
      if (!again) throw error;
      const result = await work(again.uri);
      save.mutate({ key: 'backupFolder', value: again.uri });
      setStatus(null);
      return result;
    }
  };

  const backUpNow = async () => {
    if (busy) return;
    setStatus(null);
    const target = folder ?? (await chooseFolder());
    if (target === null) return;
    await whileBusy(
      setBusy,
      async () => {
        const now = new Date();
        const text = await backupText(now);
        await inFolder(target, (uri) => writeBackupToFolder(uri, text, now));
        save.mutate({ key: 'lastBackup', value: now.toISOString() });
        done('Backed up to your folder.');
      },
      (error) => {
        logAppError('backup', error);
        fail("Couldn't write to the folder. Choose it again.");
      },
    );
  };

  const share = async () => {
    if (busy) return;
    setStatus(null);
    await whileBusy(
      setBusy,
      async () => {
        const now = new Date();
        // Not stamped as "Last backup": the share sheet also closes when the user cancels it, so
        // there is no telling whether the file was saved anywhere.
        await shareBackup(await backupText(now), now);
      },
      (error) => {
        logAppError('backup-share', error);
        fail("Couldn't share the backup. Please try again.");
      },
    );
  };

  const replace = (backup: AppBackup) =>
    whileBusy(
      setBusy,
      () => {
        replaceFromBackup(backupTables, backup, republishReceipts);
        void queryClient.invalidateQueries();
        done('Restored. Your apps now hold the backup’s data.');
      },
      (error) => {
        logAppError('restore', error);
        fail("Couldn't restore. Nothing was changed.");
      },
    );

  /** Copies what is there now, then restores; without a copy only if the user still wants to. */
  const copyAndReplace = async (backup: AppBackup) => {
    let copied = false;
    await whileBusy(
      setBusy,
      () => {
        takeSnapshot('before-restore');
        copied = true;
        pruneSnapshots();
      },
      (error) => logAppError('snapshot', error),
    );
    if (copied) return replace(backup);
    Alert.alert(
      'Restore without a safety copy?',
      "Hive couldn't copy your current data first (the phone may be full). If you go on, this can’t be undone.",
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Restore Anyway', style: 'destructive', onPress: () => void replace(backup) },
      ],
    );
  };

  const replaceWith = async (text: string) => {
    const result = await openAppBackup(text, backupTables, nativeDigest, {
      schema: schemaVersion(),
      required: tablesInEveryBackup,
    });
    if (!result.ok) return fail(result.reason);
    const { backup } = result;
    const madeAt = new Date(backup.exportedAt);
    const made = Number.isNaN(madeAt.getTime())
      ? 'This backup does not say when it was made.'
      : `This backup was made on ${formatDate(localMinute(madeAt))}.`;
    const empty =
      backupRowCount(backup) === 0 ? ' It is empty: every app will be left without data.' : '';
    let lost: string[] = [];
    try {
      lost = appsLeftEmpty(backup);
    } catch (error) {
      // Data that can't be read is no reason to refuse the backup that would replace it.
      logAppError('restore-check', error);
    }
    const gone =
      empty === '' && lost.length > 0
        ? ` It has nothing for ${lost.join(' and ')}, so what you have there now will be gone.`
        : '';
    Alert.alert(
      'Replace everything in Hive?',
      `${made}${empty}${gone} Health, Habits, Money (with its businesses), Split, Wallet and the Home layout are replaced by what is in it. Settings stay as they are. What you have now is copied on this phone first, so you can undo this.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Replace', style: 'destructive', onPress: () => void copyAndReplace(backup) },
      ],
    );
  };

  /** Reads a backup, then asks before restoring it. */
  const restoreFrom = async (read: () => Promise<string | null>, failure: string) => {
    if (busy) return;
    setStatus(null);
    await whileBusy(
      setBusy,
      async () => {
        const text = await read();
        if (text !== null) await replaceWith(text);
      },
      (error) => {
        logAppError('restore-read', error);
        fail(failure);
      },
    );
  };

  const restoreFromFile = () => restoreFrom(pickBackupText, "Couldn't read that file.");

  const restoreLatest = async () => {
    if (folder === null) return fail('Choose a backup folder first.');
    await restoreFrom(async () => {
      const text = await inFolder(folder, readLatestFromFolder);
      if (text === null) fail('There is no backup in that folder yet.');
      return text;
    }, "Couldn't open the folder. Choose it again.");
  };

  return {
    status,
    busy,
    chooseFolder,
    backUpNow,
    share,
    restoreFromFile,
    restoreLatest,
    ...copies,
  };
}
