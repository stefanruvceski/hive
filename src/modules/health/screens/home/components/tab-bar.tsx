import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { GlassSurface } from '@/components/ui/glass-surface';
import { Icon, type IconName } from '@/components/ui/icon';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { AppTints, Layout, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme, useThemeName } from '@/hooks/use-theme';

export type HealthTab = 'week' | 'train' | 'trends' | 'body';

export const healthTabs: readonly { id: HealthTab; label: string; icon: IconName }[] = [
  {
    id: 'week',
    label: 'Week',
    icon: { ios: 'calendar', android: 'calendar_today', web: 'calendar_today' },
  },
  {
    id: 'train',
    label: 'Train',
    icon: { ios: 'dumbbell', android: 'fitness_center', web: 'fitness_center' },
  },
  {
    id: 'trends',
    label: 'Trends',
    icon: { ios: 'chart.xyaxis.line', android: 'show_chart', web: 'show_chart' },
  },
  {
    id: 'body',
    label: 'Body',
    icon: { ios: 'heart', android: 'favorite', web: 'favorite' },
  },
];

/** Health's own tabs, at the bottom where the thumb is. */
export function TabBar({ tab, onSelect }: { tab: HealthTab; onSelect: (tab: HealthTab) => void }) {
  const theme = useTheme();
  const tint = AppTints.health[useThemeName()];
  const ripple = useRipple();
  const { bottom } = useSafeAreaInsets();
  return (
    <View style={[styles.place, { paddingBottom: Math.max(bottom, Spacing.two) }]}>
      <GlassSurface kind="bar" radius={Layout.radius.dock} style={styles.bar}>
        <View role="tablist" aria-label="Health" style={styles.tabs}>
          {healthTabs.map(({ id, label, icon }) => {
            const selected = id === tab;
            return (
              <Pressable
                key={id}
                role="tab"
                aria-selected={selected}
                aria-label={label}
                onPress={() => onSelect(id)}
                android_ripple={{ ...ripple, borderless: true }}
                testID={`health-tab-${id}`}
                style={({ pressed }) => [styles.tab, pressFade(pressed)]}>
                <Icon
                  name={icon}
                  size={Layout.health.tabs.glyph}
                  tintColor={selected ? tint : theme.iconMuted}
                />
                <ThemedText
                  type="tileLabel"
                  {...(selected ? { tint: 'health' as const } : {})}
                  maxFontSizeMultiplier={1.4}>
                  {label}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>
      </GlassSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  place: { paddingHorizontal: Layout.screenMargin, paddingTop: Spacing.two },
  bar: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  tabs: { flexDirection: 'row' },
  tab: {
    flex: 1,
    minHeight: Layout.health.tabs.height,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.half,
    paddingVertical: Spacing.one,
  },
});
