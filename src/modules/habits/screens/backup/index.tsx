import { useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { GlassSurface } from '@/components/ui/glass-surface';
import { PrimaryButton } from '@/components/ui/primary-button';
import { ScreenHeader } from '@/components/ui/screen-header';
import { Wallpaper } from '@/components/ui/wallpaper';
import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';
import { goBack } from '@/utils/navigation';

import { exportBackupFile, pickBackupText } from '../../data/backup-files';
import { useImportBackup } from '../../data/backup-queries';
import { BackupTooLargeError, parseBackup, tooLarge } from '../../domain/backup';

type Status = { kind: 'done' | 'error'; text: string } | null;

/** Runs a file action to its end. Outside the component: React Compiler skips one with `finally`. */
async function settled(
  action: () => Promise<void>,
  onError: (error: unknown) => void,
  onSettled: () => void,
): Promise<void> {
  try {
    await action();
  } catch (error) {
    onError(error);
  } finally {
    onSettled();
  }
}

/**
 * Habits' data on the phone, as a file: export it, or bring one back. Nothing leaves the phone by
 * itself.
 */
export function HabitsBackup() {
  const insets = useSafeAreaInsets();
  const importBackup = useImportBackup();
  const [status, setStatus] = useState<Status>(null);
  // A second tap while the share sheet, the file picker or an import is still open does nothing.
  const inFlight = useRef(false);

  const exportData = () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setStatus(null);
    void settled(
      exportBackupFile,
      () => setStatus({ kind: 'error', text: "Couldn't export. Please try again." }),
      () => {
        inFlight.current = false;
      },
    );
  };

  const replaceWith = (backup: Parameters<typeof importBackup.mutate>[0]) => {
    if (inFlight.current) return;
    inFlight.current = true;
    importBackup.mutate(backup, {
      onSuccess: () =>
        setStatus({ kind: 'done', text: 'Imported. Your Habits data was replaced.' }),
      onError: () => setStatus({ kind: 'error', text: "Couldn't import. Nothing was changed." }),
      onSettled: () => {
        inFlight.current = false;
      },
    });
  };

  const readPicked = async () => {
    const text = await pickBackupText();
    if (text === null) return;
    const result = parseBackup(text);
    if (!result.ok) {
      setStatus({ kind: 'error', text: result.reason });
      return;
    }
    Alert.alert(
      'Replace your Habits data?',
      'Everything in Habits is replaced by what is in the file. This can’t be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Replace', style: 'destructive', onPress: () => replaceWith(result.backup) },
      ],
    );
  };

  const importData = () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setStatus(null);
    void settled(
      readPicked,
      (error) =>
        setStatus({
          kind: 'error',
          text: error instanceof BackupTooLargeError ? tooLarge : "Couldn't read that file.",
        }),
      () => {
        inFlight.current = false;
      },
    );
  };

  return (
    <Wallpaper style={styles.container} testID="habits-backup-screen">
      <SafeAreaView edges={['top', 'right', 'left']} style={styles.container}>
        <View style={styles.width}>
          <ScreenHeader
            title="Backup"
            onBack={() => goBack()}
            backTestID="habits-backup-back"
            titleTestID="habits-backup-title"
          />
        </View>
        <ScrollView
          contentContainerStyle={[
            styles.width,
            styles.content,
            { paddingBottom: insets.bottom + Spacing.five },
          ]}
          testID="habits-backup-scroll">
          <ThemedText themeColor="textSecondary">
            Your habits, to-dos, mood and reminders live only on this phone. Export them to a file
            to keep a copy or move to a new phone.
          </ThemedText>
          <GlassSurface kind="glass" radius={Layout.radius.row} style={styles.card}>
            <ThemedText type="headline">Export</ThemedText>
            <ThemedText themeColor="textSecondary">
              Saves a file you choose where to put: Files, AirDrop, your drive.
            </ThemedText>
            <PrimaryButton label="Export data" onPress={exportData} testID="habits-backup-export" />
          </GlassSurface>
          <GlassSurface kind="glass" radius={Layout.radius.row} style={styles.card}>
            <ThemedText type="headline">Import</ThemedText>
            <ThemedText themeColor="textSecondary">
              Replaces everything in Habits with a file you exported before.
            </ThemedText>
            <PrimaryButton
              label="Import data"
              disabled={importBackup.isPending}
              onPress={importData}
              testID="habits-backup-import"
            />
          </GlassSurface>
          {status && (
            <ThemedText
              role="alert"
              themeColor={status.kind === 'error' ? 'danger' : 'textSecondary'}
              testID="habits-backup-status">
              {status.text}
            </ThemedText>
          )}
        </ScrollView>
      </SafeAreaView>
    </Wallpaper>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  width: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Layout.screenMargin,
  },
  content: { gap: Layout.sectionGap },
  card: { padding: Spacing.three, gap: Spacing.two },
});
