import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Layout, Spacing } from '@/constants/theme';

/** From here a value beside its label is too narrow. */
const STACK_FONT_SCALE = 1.5;

/** A label and what it is; the value goes under the label at large text sizes. */
export function InfoRow({
  label,
  value,
  testID,
}: {
  label: string;
  value: string;
  testID: string;
}) {
  const stacked = useWindowDimensions().fontScale >= STACK_FONT_SCALE;
  return (
    <View style={[styles.row, stacked && styles.stacked]} accessible>
      <ThemedText themeColor="textSecondary">{label}</ThemedText>
      <ThemedText style={stacked ? undefined : styles.value} testID={testID}>
        {value}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: Layout.minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.one,
  },
  stacked: { flexDirection: 'column', alignItems: 'flex-start', gap: Spacing.half },
  value: { flex: 1, textAlign: 'right' },
});
