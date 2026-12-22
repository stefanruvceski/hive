import { useEffect } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { FormError } from '@/components/ui/form-error';
import { Layout, Spacing } from '@/constants/theme';
import { useAppSettings } from '@/hooks/use-app-settings';
import { useFormatDate } from '@/hooks/use-format-date';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { announce } from '@/lib/announce';
import { isBackupOld } from '@/lib/backup/app-backup';
import type { SnapshotKind } from '@/lib/db/snapshots';

import { askOwner } from '../ask-owner';
import { useBackup } from '../use-backup';
import { localMinute } from '../use-backup-copies';
import { SettingsGroup } from './settings-group';
import { SettingsRow } from './settings-row';

/** The folder's name from its URI: `file:///…/Backups/` → `Backups`; a malformed escape shows as is. */
const folderName = (uri: string) => {
  const last = uri.replace(/\/+$/, '').split(/[/:]/).pop() ?? '';
  try {
    return decodeURIComponent(last) || 'Chosen';
  } catch {
    return last || 'Chosen';
  }
};

const copyLabels: Record<SnapshotKind, string> = {
  daily: 'Daily copy',
  'before-update': 'Before an update',
  'before-restore': 'Before a restore',
};

const about =
  'Every app in one file. Back up when you like: to the folder you choose (it stays if Hive is deleted) or to anywhere through Share. Keys and sign-ins are never in it.';
// iOS gives an app no lasting access to a folder (use-backup.ts asks for it again when needed).
const aboutFolder =
  Platform.OS === 'ios' ? ' Your iPhone may ask you to choose the folder again after a while.' : '';

/** Backup and restore of every app as one file, and the copies Hive keeps on the phone by itself. */
export function BackupGroup() {
  const { data } = useAppSettings();
  const formatDate = useFormatDate();
  const backup = useBackup(data?.backupFolder ?? null);
  const disabled = backup.busy;
  const lockedApps = data?.lockedApps ?? [];
  const now = useNow();
  const old = data !== undefined && isBackupOld(data.lastBackup, now);

  /** Everything here reads or replaces the locked apps' data too, so it asks like they do. */
  const guarded = (reason: string, work: () => unknown) => () =>
    void askOwner(lockedApps, reason).then((allowed) => (allowed ? work() : undefined));
  const minute = (at: Date) => (Number.isNaN(at.getTime()) ? 'Never' : formatDate(localMinute(at)));

  return (
    <>
      <SettingsGroup title="Backup" footnote={`${about}${aboutFolder}`} testID="settings-backup">
        <SettingsRow
          label="Back Up Now"
          action
          disabled={disabled}
          onPress={guarded('Back up every app', backup.backUpNow)}
          testID="settings-backup-now"
        />
        <SettingsRow
          label="Folder"
          value={data?.backupFolder ? folderName(data.backupFolder) : 'Not set up'}
          disabled={disabled}
          onPress={() => void backup.chooseFolder()}
          testID="settings-backup-folder"
        />
        <SettingsRow
          label="Last Backup"
          value={data?.lastBackup ? minute(new Date(data.lastBackup)) : 'Never'}
          testID="settings-backup-last"
        />
        {old && (
          <ThemedText type="footnote" style={styles.status} testID="settings-backup-old">
            {data.lastBackup === null
              ? 'You have no backup yet. If this phone is lost, so is everything in Hive.'
              : 'Your last backup is more than 30 days old. Everything newer is only on this phone.'}
          </ThemedText>
        )}
        <SettingsRow
          label="Restore Latest Backup"
          action
          disabled={disabled}
          onPress={guarded('Restore a backup', backup.restoreLatest)}
          testID="settings-restore-latest"
        />
        <SettingsRow
          label="Restore from File…"
          action
          disabled={disabled}
          onPress={guarded('Restore a backup', backup.restoreFromFile)}
          testID="settings-restore-file"
        />
        {backup.canUndoRestore && (
          <SettingsRow
            label="Undo Last Restore"
            action
            disabled={disabled}
            onPress={guarded('Undo the last restore', backup.undoRestore)}
            testID="settings-restore-undo"
          />
        )}
        <SettingsRow
          label="Share Backup…"
          action
          disabled={disabled}
          onPress={guarded('Share a backup', backup.share)}
          testID="settings-backup-share"
        />
        {backup.busy ? <Working /> : null}
        {backup.status ? (
          <View style={styles.status}>
            {backup.status.kind === 'error' ? (
              <FormError
                type="footnote"
                message={backup.status.text}
                testID="settings-backup-status"
              />
            ) : (
              <Done text={backup.status.text} />
            )}
          </View>
        ) : null}
      </SettingsGroup>

      {backup.copies.length > 0 && (
        <SettingsGroup
          title="Copies on This Phone"
          footnote="Hive makes one a day, and one before an update or a restore. Tap one to go back to it. They go when Hive is deleted, so they do not replace a backup."
          testID="settings-copies">
          {backup.copies.map((copy) => (
            <SettingsRow
              key={copy.name}
              label={copyLabels[copy.kind]}
              value={minute(new Date(copy.madeAt))}
              disabled={disabled}
              onPress={guarded('Go back to a copy', () => backup.restoreCopy(copy))}
              testID={`settings-copy-${copy.kind}-${copy.madeAt}`}
            />
          ))}
        </SettingsGroup>
      )}
    </>
  );
}

/** Backing up blocks the app for a moment when there is a lot of data; the rows are off meanwhile. */
function Working() {
  const theme = useTheme();
  return (
    <View
      role="progressbar"
      accessible
      aria-label="Working on it"
      style={[styles.status, styles.working]}
      testID="settings-backup-busy">
      <ActivityIndicator color={theme.textSecondary} />
      <ThemedText type="footnote">Working on it…</ThemedText>
    </View>
  );
}

function Done({ text }: { text: string }) {
  // iOS has no live regions, so it is said out loud.
  useEffect(() => announce(text), [text]);
  return (
    <ThemedText
      type="footnote"
      themeColor="textSecondary"
      role="alert"
      testID="settings-backup-status">
      {text}
    </ThemedText>
  );
}

const styles = StyleSheet.create({
  status: {
    paddingHorizontal: Layout.listRow.paddingHorizontal,
    paddingVertical: Spacing.three,
  },
  working: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
