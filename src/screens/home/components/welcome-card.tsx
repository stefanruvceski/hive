import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { GlassCard } from '@/components/ui/glass-card';
import { HiveLogo } from '@/components/ui/hive-logo';
import { PrimaryButton } from '@/components/ui/primary-button';
import { TextButton } from '@/components/ui/text-button';
import { Layout, Spacing } from '@/constants/theme';
import { useSetAppSetting } from '@/hooks/use-app-settings';
import { useLogo } from '@/hooks/use-logo';

/**
 * The first run: what Hive is, and the two things worth doing before anything else. It is in
 * nobody's way (the apps above it work), and goes for good with the first app opened, the first
 * change in Customize, or "Not now".
 */
export function WelcomeCard({ width }: { width: number }) {
  const logo = useLogo();
  const save = useSetAppSetting();

  return (
    <GlassCard style={[styles.card, { width }]} testID="home-welcome">
      <View style={styles.title}>
        <HiveLogo logo={logo} />
        <ThemedText type="headline" role="heading" style={styles.name}>
          Welcome to Hive
        </ThemedText>
      </View>
      <ThemedText type="body" themeColor="textSecondary">
        Your small apps in one place. Everything you enter stays on this phone, so back it up now
        and then in Settings.
      </ThemedText>
      <PrimaryButton
        label="Choose apps"
        onPress={() => router.push('/customize')}
        testID="home-welcome-apps"
      />
      <View style={styles.links}>
        <TextButton
          label="Restore a backup"
          onPress={() => router.push('/settings')}
          testID="home-welcome-restore"
        />
        <TextButton
          label="Not now"
          onPress={() => save.mutate({ key: 'welcomeDone', value: true })}
          testID="home-welcome-dismiss"
        />
      </View>
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: Spacing.three,
    gap: Spacing.two,
  },
  title: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Layout.listRow.gap,
  },
  name: {
    flex: 1,
  },
  links: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: Spacing.three,
  },
});
