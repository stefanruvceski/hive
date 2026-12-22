import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { GlassSurface } from '@/components/ui/glass-surface';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { Layout, Spacing } from '@/constants/theme';
import { formatMinor, formatWhole } from '@/utils/amount';

import { ShareBar } from './share-bar';
import type { BudgetUse } from '../../domain/budgets';

type Use = BudgetUse<{ id: string; emoji: string; name: string }>;

/** The most used budgets shown; the rest are one tap away. */
const shown = 3;

/** What a budget near or past its limit needs said; null while there is room. */
export function budgetNote({ state, spent, limit }: Omit<Use, 'category'>): string | null {
  if (state === 'ok') return null;
  if (state === 'warn') return `${formatMinor(limit - spent)} left`;
  return spent > limit ? `${formatMinor(spent - limit)} over` : 'All used';
}

/** The month's fullest budgets, with a word at 80% and at the limit; opens Budgets. */
export function BudgetStrip({ budgets, month }: { budgets: readonly Use[]; month: string }) {
  const ripple = useRipple();
  if (budgets.length === 0) return null;
  const attention = budgets.filter((budget) => budget.state !== 'ok').length;
  const summary =
    attention === 0
      ? 'All within their limits'
      : `${attention} of ${budgets.length} close to or over the limit`;
  return (
    <GlassSurface kind="glass" radius={Layout.radius.row}>
      <Pressable
        role="button"
        aria-label={`Budgets. ${summary}`}
        onPress={() => router.push({ pathname: '/money/budgets', params: { month } })}
        android_ripple={ripple}
        testID="money-budget-strip"
        style={({ pressed }) => [styles.card, pressFade(pressed)]}>
        {budgets.slice(0, shown).map((budget) => {
          const note = budgetNote(budget);
          return (
            <View
              key={budget.category.id}
              style={styles.budget}
              testID={`money-budget-strip-${budget.category.id}`}>
              <View style={styles.row}>
                <ThemedText type="footnote" themeColor="text" style={styles.name}>
                  {`${budget.category.emoji} ${budget.category.name}`}
                </ThemedText>
                <ThemedText
                  type="footnote"
                  themeColor={note ? 'danger' : 'textTertiary'}
                  style={styles.value}>
                  {`${formatWhole(budget.spent)} of ${formatWhole(budget.limit)}${note ? ` · ${note}` : ''}`}
                </ThemedText>
              </View>
              <ShareBar share={budget.ratio} tone={note ? 'danger' : 'accent'} />
            </View>
          );
        })}
      </Pressable>
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  card: { padding: Spacing.three, gap: Spacing.three },
  budget: { gap: Spacing.one },
  // Wraps at large text sizes instead of squeezing the name.
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: Spacing.three,
  },
  name: { flexShrink: 1 },
  value: { flexShrink: 1, textAlign: 'right' },
});
