import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { GlassButton } from '@/components/ui/glass-button';
import { showSnackbar } from '@/components/ui/snackbar';
import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { goBack } from '@/utils/navigation';

import { useIsSyncing, useSyncHealth } from '../../../data/sync';
import { openConnections, openSettings } from '../../links';

/** The top of every tab: Back, Settings, and a large title. */
export function TabHeading({
  title,
  over,
  trailing,
}: {
  title: string;
  over?: string;
  trailing?: ReactNode;
}) {
  return (
    <View style={styles.heading}>
      <View style={styles.buttons}>
        <GlassButton
          icon={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }}
          label="Back"
          onPress={() => goBack()}
          testID="health-back"
        />
        <View style={styles.end}>
          {trailing}
          <GlassButton
            icon={{ ios: 'gearshape', android: 'settings', web: 'settings' }}
            label="Health settings"
            onPress={openSettings}
            testID="health-settings"
          />
        </View>
      </View>
      {over ? <ThemedText type="date">{over}</ThemedText> : null}
      <ThemedText type="title" role="heading" testID="health-title">
        {title}
      </ThemedText>
    </View>
  );
}

/** Pulling a tab down asks every connected service for what is new. */
export function useSyncControl() {
  const theme = useTheme();
  const sync = useSyncHealth();
  const syncing = useIsSyncing();
  const start = () =>
    sync.mutate(undefined, {
      onSuccess: ({ failed, synced }) => {
        const [first] = failed;
        if (first) {
          showSnackbar({ message: first.message, tone: 'error' });
        } else if (synced.length === 0) {
          showSnackbar({
            message: 'Connect your watch to see its workouts and sleep here.',
            actionLabel: 'Connect',
            onAction: openConnections,
          });
        }
      },
    });
  return (
    <RefreshControl
      refreshing={syncing}
      onRefresh={start}
      tintColor={theme.accent}
      colors={[theme.accentStrong]}
      progressBackgroundColor={theme.background}
    />
  );
}

/** A tab that scrolls as a whole. */
export function TabPage({
  title,
  over,
  children,
  testID,
}: {
  title: string;
  over?: string;
  children: ReactNode;
  testID: string;
}) {
  const refresh = useSyncControl();
  return (
    <ScrollView
      refreshControl={refresh}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={tabContent}
      testID={testID}>
      <TabHeading title={title} over={over} />
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Layout.screenMargin,
    paddingBottom: Spacing.four,
    gap: Layout.sectionGap,
  },
  heading: { gap: Spacing.half },
  buttons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: Spacing.two,
  },
  end: { flexDirection: 'row', gap: Spacing.two },
});

/** The content of a tab, also for one that is a virtualized list. */
export const tabContent = styles.content;
