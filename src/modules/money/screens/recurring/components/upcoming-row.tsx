import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Layout, Spacing } from '@/constants/theme';
import { useFormatDate } from '@/hooks/use-format-date';

import type { Rule } from '../../../data/recurring-queries';
import { entryAmount } from '../../../domain/labels';

/** Something a rule will add in the next days: the day, what and how much. */
export function UpcomingRow({ rule, date, name }: { rule: Rule; date: string; name: string }) {
  const formatDate = useFormatDate();
  const { text, moneyIn } = entryAmount(rule);
  return (
    <View accessible style={styles.row} testID={`money-upcoming-${rule.id}-${date}`}>
      <View style={styles.text}>
        <ThemedText>{name}</ThemedText>
        <ThemedText type="footnote" themeColor="textTertiary">
          {[formatDate(date), rule.note].filter(Boolean).join(' · ')}
        </ThemedText>
      </View>
      <ThemedText themeColor={moneyIn ? 'accentText' : 'text'}>{text}</ThemedText>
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
