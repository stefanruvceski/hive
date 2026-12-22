import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ui/screen-header';
import { Wallpaper } from '@/components/ui/wallpaper';
import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';
import { goBack } from '@/utils/navigation';

import { AppInfoCard } from './components/app-info-card';
import { BackupGroup } from './components/backup-group';
import { DataGroup } from './components/data-group';
import { Preferences } from './components/preferences';

/** Settings from docs/design/canvas/Settings.dc.html: preferences, backup and data, help, about. */
export function Settings() {
  const insets = useSafeAreaInsets();

  return (
    <Wallpaper style={styles.container}>
      {/* No bottom edge: the list scrolls to the screen edge and clears the home indicator with
          padding, instead of being cut off above it. */}
      <SafeAreaView edges={['top', 'right', 'left']} style={styles.container}>
        <View style={styles.headerWrap}>
          <ScreenHeader
            title="Settings"
            onBack={() => goBack()}
            backTestID="settings-back"
            titleTestID="settings-title"
          />
        </View>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.five }]}
          testID="settings-scroll">
          <Preferences />
          <BackupGroup />
          <DataGroup />
          <AppInfoCard />
        </ScrollView>
      </SafeAreaView>
    </Wallpaper>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Layout.screenMargin,
    paddingTop: Spacing.two,
    gap: Layout.labelGap,
  },
  headerWrap: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Layout.screenMargin,
  },
});
