import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { type ThemeColor, Layout, Spacing } from '@/constants/theme';

/** A tappable list row: an optional leading emoji, a title with a subtitle, and a value on the right. */
export function ListRow({
  title,
  subtitle,
  leading,
  value,
  valueNote,
  valueColor = 'text',
  onPress,
  testID,
}: {
  title: string;
  subtitle?: string;
  leading?: string;
  value?: string;
  valueNote?: string;
  valueColor?: ThemeColor;
  onPress?: () => void;
  testID: string;
}) {
  const label = [title, subtitle, value, valueNote].filter(Boolean).join(', ');
  return (
    <Pressable
      role={onPress ? 'button' : undefined}
      aria-label={label}
      disabled={!onPress}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      {leading ? (
        <ThemedText style={styles.leading} aria-hidden>
          {leading}
        </ThemedText>
      ) : null}
      <View style={styles.text}>
        <ThemedText numberOfLines={1}>{title}</ThemedText>
        {subtitle ? (
          <ThemedText type="footnote" themeColor="textTertiary" numberOfLines={1}>
            {subtitle}
          </ThemedText>
        ) : null}
      </View>
      {value ? (
        <View style={styles.value}>
          <ThemedText themeColor={valueColor} numberOfLines={1}>
            {value}
          </ThemedText>
          {valueNote ? (
            <ThemedText type="footnote" themeColor="textTertiary" numberOfLines={1}>
              {valueNote}
            </ThemedText>
          ) : null}
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: Layout.minTouchAndroid,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.one,
  },
  pressed: { opacity: 0.6 },
  leading: { fontSize: 22, width: 30, textAlign: 'center' },
  text: { flex: 1, gap: Spacing.half },
  value: { alignItems: 'flex-end', gap: Spacing.half, maxWidth: '50%' },
});
