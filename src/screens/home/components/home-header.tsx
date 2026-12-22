import { router } from 'expo-router';
import { type LayoutChangeEvent, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { GlassButton } from '@/components/ui/glass-button';
import { Layout, Spacing } from '@/constants/theme';

import { dateLine, greeting } from '../greeting';

type Props = {
  now: Date;
  /** Distance from the screen top (safe area + design offset). */
  top: number;
  /** Side space, so the text and the button line up with the cards on every window width. */
  inset: number;
  /** Stays in place while the content scrolls under it; off, it is part of the content. */
  fixed: boolean;
  /** Reports the header's height so content can start under it. */
  onLayout?: (event: LayoutChangeEvent) => void;
};

/** Home's header: date line, greeting, Search and the Settings button (Main.dc.html). */
export function HomeHeader({ now, top, inset, fixed, onLayout }: Props) {
  return (
    <View
      style={[styles.header, fixed && styles.fixed, { paddingTop: top, paddingHorizontal: inset }]}
      onLayout={onLayout}
      testID="home-header">
      <View style={styles.text}>
        <ThemedText type="date" testID="home-date">
          {dateLine(now)}
        </ThemedText>
        <ThemedText type="title" role="heading" testID="home-title">
          {greeting(now)}
        </ThemedText>
      </View>
      <View style={styles.buttons}>
        <GlassButton
          icon={{ ios: 'magnifyingglass', android: 'search', web: 'search' }}
          label="Search"
          onPress={() => router.push('/search')}
          testID="home-search"
        />
        <GlassButton
          icon={{ ios: 'gearshape', android: 'settings', web: 'settings' }}
          label="Settings"
          onPress={() => router.push('/settings')}
          testID="home-settings"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Layout.gridGapAcross,
  },
  // Over the content, which scrolls under it.
  fixed: {
    position: 'absolute',
    top: 0,
    start: 0,
    end: 0,
  },
  // Close together: the longest greeting has to fit beside them on a 360 dp phone.
  buttons: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  text: {
    flex: 1,
    gap: Spacing.half,
  },
});
