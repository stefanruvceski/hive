import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppTints, type AppTint, Layout, Spacing } from '@/constants/theme';
import { useThemeEffects, useThemeName } from '@/hooks/use-theme';

type Props = {
  title: string;
  /** "152 / 150 min" */
  label: string;
  /** 0…1 */
  share: number;
  tint?: AppTint;
  testID: string;
};

/** How far a target is: its name, the numbers, and a bar. */
export function ProgressBar({ title, label, share, tint = 'health', testID }: Props) {
  const color = AppTints[tint][useThemeName()];
  const { ringTrackAlpha } = useThemeEffects();
  const percent = Math.min(100, Math.max(0, share * 100));
  return (
    <View
      style={styles.bar}
      role="progressbar"
      accessible
      aria-label={`${title}, ${label}`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percent)}
      testID={testID}>
      <View style={styles.text}>
        <ThemedText type="segment">{title}</ThemedText>
        <ThemedText type="hint">{share >= 1 ? `${label} ✓` : label}</ThemedText>
      </View>
      <View style={[styles.track, { backgroundColor: color + ringTrackAlpha }]}>
        <View style={[styles.fill, { backgroundColor: color, width: `${percent}%` }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { gap: Spacing.one },
  text: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: Spacing.three,
  },
  track: { height: Layout.health.bar, borderRadius: Layout.health.bar / 2, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: Layout.health.bar / 2 },
});
