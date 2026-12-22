import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { GlassSurface } from '@/components/ui/glass-surface';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { Layout, Spacing } from '@/constants/theme';
import { useFormatDate } from '@/hooks/use-format-date';
import { formatExact, formatMinor } from '@/utils/amount';

import type { Entry, Item } from '../../../data/queries';
import { monthLabel, monthOf, shiftMonth } from '../../../domain/dates';
import { entryTitle, type Labels } from '../../../domain/labels';
import { changePercent, monthOutlook, monthSummary } from '../../../domain/overview';
import { Group } from '../../components/fields';
import { ShareBar } from '../../components/share-bar';

type Props = {
  /** This month's entries and the ones of the months it is compared with. */
  entries: Entry[];
  items: Item[];
  month: string;
  today: string;
  labels: Labels;
};

/** A month: what was spent, against earlier months, by category, and the biggest expenses. */
export function MonthView({ entries, items, month, today, labels }: Props) {
  const mine = entries.filter((entry) => monthOf(entry.date) === month);
  const summary = monthSummary(mine, items);
  if (mine.length === 0) {
    return (
      <ThemedText themeColor="textTertiary" testID="money-overview-empty">
        Nothing to show for this period yet.
      </ThemedText>
    );
  }
  const { totals } = summary;
  return (
    <>
      <GlassSurface kind="glass" radius={Layout.radius.row} style={styles.card}>
        <ThemedText type="footnote" themeColor="textTertiary">
          Spent
        </ThemedText>
        <ThemedText type="headline" testID="money-overview-spent">
          {formatMinor(totals.expense)}
        </ThemedText>
        <ThemedText type="footnote" themeColor="textTertiary" testID="money-overview-income">
          {`Income ${formatMinor(totals.income)}${totals.payout === 0 ? '' : ` · Payouts ${formatMinor(totals.payout)}`}`}
        </ThemedText>
        <Comparison entries={entries} spent={totals.expense} month={month} today={today} />
      </GlassSurface>
      <Group title="By category">
        {summary.byCategory.length === 0 ? (
          <ThemedText themeColor="textTertiary">No spending this month.</ThemedText>
        ) : (
          summary.byCategory.map((row) => (
            <CategoryRow
              key={row.categoryId}
              {...row}
              name={labels.categories.get(row.categoryId) ?? 'No category'}
              month={month}
            />
          ))
        )}
      </Group>
      {summary.biggest.length > 0 ? (
        <Group title="Biggest expenses">
          {summary.biggest.map((entry) => (
            <BigExpense key={entry.id} entry={entry} labels={labels} />
          ))}
        </Group>
      ) : null}
    </>
  );
}

/** Spending next to last month and the usual; while the month runs, where it is heading. */
function Comparison({
  entries,
  spent,
  month,
  today,
}: {
  entries: Entry[];
  spent: number;
  month: string;
  today: string;
}) {
  const { previous, average, estimate } = monthOutlook(entries, month, today);
  const change = changePercent(spent, previous);
  const before = monthLabel(shiftMonth(month, -1));
  const running = month === monthOf(today);
  const lines = [
    change === null
      ? null
      : `${change === 0 ? 'The same as' : `${Math.abs(change)}% ${change > 0 ? 'more' : 'less'} than`} ${before}${running ? ' by this day' : ''} (${formatMinor(previous)})`,
    average === null || average === 0 ? null : `Usually ${formatMinor(average)} a month`,
    estimate === null || estimate <= 0
      ? null
      : `About ${formatMinor(estimate)} by the end of the month`,
  ].filter((line) => line !== null);
  if (lines.length === 0) return null;
  return (
    <ThemedText type="footnote" themeColor="textTertiary" testID="money-overview-comparison">
      {lines.join('\n')}
    </ThemedText>
  );
}

function CategoryRow({
  categoryId,
  spent,
  share,
  name,
  month,
}: {
  categoryId: string;
  spent: number;
  share: number;
  name: string;
  month: string;
}) {
  const ripple = useRipple();
  const value = `${formatMinor(spent)} · ${Math.round(share * 100)}%`;
  return (
    <Pressable
      role="button"
      aria-label={`${name}, ${value}. Show its entries`}
      onPress={() =>
        router.push({ pathname: '/money/search', params: { category: categoryId, month } })
      }
      android_ripple={ripple}
      testID={`money-overview-category-${categoryId}`}
      style={({ pressed }) => [styles.category, pressFade(pressed)]}>
      <View style={styles.row}>
        <ThemedText style={styles.text}>{name}</ThemedText>
        <ThemedText themeColor="textTertiary">{value}</ThemedText>
      </View>
      <ShareBar share={share} />
    </Pressable>
  );
}

function BigExpense({ entry, labels }: { entry: Entry; labels: Labels }) {
  const ripple = useRipple();
  const formatDate = useFormatDate();
  const title = entry.itemName ?? entryTitle(entry, labels);
  const detail = [formatDate(entry.date), entry.note].filter(Boolean).join(' · ');
  const amount = formatExact(entry.amountRsdMinor);
  return (
    <Pressable
      role="button"
      aria-label={`${title}, ${amount}, ${detail}`}
      onPress={() => router.push({ pathname: '/money/entry', params: { id: entry.id } })}
      android_ripple={ripple}
      testID={`money-overview-biggest-${entry.id}`}
      style={({ pressed }) => [styles.expense, pressFade(pressed)]}>
      <View style={styles.text}>
        <ThemedText>{title}</ThemedText>
        <ThemedText type="footnote" themeColor="textTertiary">
          {detail}
        </ThemedText>
      </View>
      <ThemedText>{amount}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { padding: Spacing.three, gap: Spacing.one },
  category: {
    minHeight: Layout.minTouchAndroid,
    justifyContent: 'center',
    gap: Spacing.one,
    paddingVertical: Spacing.one,
  },
  // Wraps at large text sizes instead of cutting the name.
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: Spacing.three,
  },
  expense: {
    minHeight: Layout.minTouchAndroid,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.one,
  },
  text: { flexShrink: 1, flexGrow: 1 },
});
