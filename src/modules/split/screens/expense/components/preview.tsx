import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Group } from '@/components/ui/form-fields';
import { Layout, Spacing } from '@/constants/theme';
import { formatExact } from '@/utils/amount';

import type { ExpenseDraft } from '../../../data/queries';
import { converted, shares } from '../../../domain/splits';

/** Each person's part of the expense as typed so far, in the group's currency too when it differs. */
export function Preview({
  draft,
  members,
  name,
  groupCurrency,
}: {
  draft: ExpenseDraft;
  members: readonly string[];
  name: (id: string) => string;
  groupCurrency: string;
}) {
  const parts = shares(draft, members);
  const inGroup = draft.currency === groupCurrency ? null : converted(draft, parts);
  return (
    <Group title="Each person’s part">
      {members.map((m) => (
        <View key={m} style={styles.row}>
          <ThemedText style={styles.name}>{name(m)}</ThemedText>
          <View style={styles.value}>
            <ThemedText style={styles.end} testID={`split-expense-preview-${m}`}>
              {formatExact(parts[m] ?? 0, draft.currency)}
            </ThemedText>
            {inGroup ? (
              <ThemedText
                type="footnote"
                themeColor="textTertiary"
                style={styles.end}
                testID={`split-expense-preview-${m}-converted`}>
                {formatExact(inGroup[m] ?? 0, groupCurrency)}
              </ThemedText>
            ) : null}
          </View>
        </View>
      ))}
    </Group>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: Layout.minTouch,
  },
  name: { flex: 1 },
  value: { maxWidth: '60%' },
  end: { textAlign: 'right' },
});
