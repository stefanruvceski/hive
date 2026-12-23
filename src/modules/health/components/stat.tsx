import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Layout, Spacing } from '@/constants/theme';

/** Numbers side by side, wrapping when the text is large. */
export function Stats({ children }: { children: ReactNode }) {
  return <View style={styles.stats}>{children}</View>;
}

type Props = {
  label: string;
  value: string;
  unit?: string;
  /** Under the number: "usually 58". */
  note?: string | null;
  testID?: string;
};

/** One number with its name. */
export function Stat({ label, value, unit, note, testID }: Props) {
  return (
    <View
      accessible
      aria-label={[label, value, unit, note].filter(Boolean).join(', ')}
      style={styles.stat}
      testID={testID}>
      <ThemedText type="footnote">{label}</ThemedText>
      <View style={styles.value}>
        <ThemedText type="headline">{value}</ThemedText>
        {unit ? (
          <ThemedText type="footnote" style={styles.unit}>
            {unit}
          </ThemedText>
        ) : null}
      </View>
      {note ? <ThemedText type="footnote">{note}</ThemedText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  stat: { flexGrow: 1, flexBasis: '28%', minWidth: Layout.health.ring.size, gap: Spacing.half },
  value: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: Spacing.one },
  unit: { flexShrink: 0 },
});
