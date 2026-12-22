import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { type ThemeColor, Layout, Spacing } from '@/constants/theme';

/** From this text size a value beside the title leaves neither enough room: it goes under it. */
const STACK_FONT_SCALE = 1.3;

/**
 * A tappable list row: an optional leading emoji, a title with a subtitle, and a value on the
 * right (under the title with large text). Long names and amounts wrap; nothing is cut off.
 */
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
  const ripple = useRipple();
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale >= STACK_FONT_SCALE;
  const label = [title, subtitle, value, valueNote].filter(Boolean).join(', ');
  return (
    <Pressable
      role={onPress ? 'button' : undefined}
      aria-label={label}
      disabled={!onPress}
      onPress={onPress}
      android_ripple={ripple}
      testID={testID}
      style={({ pressed }) => [styles.row, pressFade(pressed)]}>
      {leading ? (
        <ThemedText style={styles.leading} aria-hidden>
          {leading}
        </ThemedText>
      ) : null}
      <View style={[styles.body, stacked && styles.stacked]}>
        <View style={stacked ? styles.stackedText : styles.text}>
          <ThemedText>{title}</ThemedText>
          {subtitle ? (
            <ThemedText type="footnote" themeColor="textTertiary">
              {subtitle}
            </ThemedText>
          ) : null}
        </View>
        {value ? (
          <View style={stacked ? styles.stackedText : styles.value}>
            <ThemedText themeColor={valueColor} style={stacked ? undefined : styles.end}>
              {value}
            </ThemedText>
            {valueNote ? (
              <ThemedText
                type="footnote"
                themeColor="textTertiary"
                style={stacked ? undefined : styles.end}>
                {valueNote}
              </ThemedText>
            ) : null}
          </View>
        ) : null}
      </View>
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
  // Wide enough for the emoji at any text size, and never narrower than its slot.
  leading: { fontSize: 22, lineHeight: 28, minWidth: 30, textAlign: 'center' },
  body: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  stacked: { flexDirection: 'column', alignItems: 'stretch' },
  text: { flex: 1, gap: Spacing.half },
  stackedText: { gap: Spacing.half },
  value: { alignItems: 'flex-end', gap: Spacing.half, maxWidth: '50%' },
  end: { textAlign: 'right' },
});
