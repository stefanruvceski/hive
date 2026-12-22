import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { GlassSurface } from '@/components/ui/glass-surface';
import { Layout, Spacing } from '@/constants/theme';
import { formatWhole } from '@/utils/amount';

import type { Totals } from '../../../domain/entries';

/** From here on three amounts side by side no longer fit (as `KeyValueRow`). */
const stackFontScale = 1.5;

/** What came in, went out and is left of the month; payouts only when there are any. */
export function MonthTotals({ totals }: { totals: Totals }) {
  const stacked = useWindowDimensions().fontScale >= stackFontScale;
  return (
    <GlassSurface kind="glass" radius={Layout.radius.row} style={styles.card} testID="money-totals">
      <View style={stacked ? styles.stack : styles.row}>
        <Total label="Income" value={totals.income} stacked={stacked} testID="money-total-income" />
        <Total
          label="Spent"
          value={totals.expense}
          stacked={stacked}
          testID="money-total-expense"
        />
        {totals.payout !== 0 ? (
          <Total
            label="Payouts"
            value={totals.payout}
            stacked={stacked}
            testID="money-total-payout"
          />
        ) : null}
        <Total label="Left" value={totals.balance} stacked={stacked} testID="money-total-balance" />
      </View>
      <ThemedText
        type="footnote"
        themeColor="textTertiary"
        style={styles.note}
        testID="money-totals-note">
        This month, in RSD
      </ThemedText>
    </GlassSurface>
  );
}

function Total({
  label,
  value,
  stacked,
  testID,
}: {
  label: string;
  value: number;
  stacked: boolean;
  testID: string;
}) {
  return (
    <View accessible style={stacked ? styles.stackedTotal : styles.total} testID={testID}>
      <ThemedText type="footnote" themeColor="textTertiary">
        {label}
      </ThemedText>
      <ThemedText
        type="headline"
        themeColor={value < 0 ? 'danger' : 'text'}
        numberOfLines={stacked ? undefined : 1}
        adjustsFontSizeToFit={!stacked}>
        {formatWhole(value)}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: Spacing.three, gap: Spacing.two },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.two },
  stack: { gap: Spacing.two },
  total: { flex: 1, gap: Spacing.one },
  stackedTotal: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  note: { textAlign: 'right' },
});
