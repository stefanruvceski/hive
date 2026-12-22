import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { Layout, Spacing } from '@/constants/theme';

/** Marks an expense as money that came back; it lowers what its category spent. */
export function RefundRow({
  value,
  onChange,
}: {
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <ThemedText>Refund</ThemedText>
        <ThemedText type="footnote" themeColor="textTertiary">
          Money back; it lowers what you spent.
        </ThemedText>
      </View>
      <ToggleSwitch
        value={value}
        onValueChange={onChange}
        label="Refund, money back"
        testID="money-entry-refund"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: Layout.minTouchAndroid,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  text: { flex: 1 },
});
