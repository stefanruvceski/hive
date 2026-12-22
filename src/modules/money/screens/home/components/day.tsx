import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { GlassSurface } from '@/components/ui/glass-surface';
import { Icon } from '@/components/ui/icon';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { SwipeRow, type SwipeRowActions } from '@/components/ui/swipe-row';
import { TextButton } from '@/components/ui/text-button';
import { Layout, Spacing } from '@/constants/theme';
import { useFormatDate } from '@/hooks/use-format-date';
import { useTheme } from '@/hooks/use-theme';
import { formatExact } from '@/utils/amount';
import type { SwipeSide } from '@/utils/swipe';

import type { Entry } from '../../../data/queries';
import { addDays } from '../../../domain/dates';
import { type DayGroup } from '../../../domain/entries';
import { entryAmount, entryTitle, type Labels, ownerName } from '../../../domain/labels';
import { receiptIdOf } from '../../../domain/receipt-entries';
import { collapseReceipts, type ReceiptGroup } from '../../../domain/receipt-groups';

export type SwipedRow = { id: string; side: SwipeSide } | null;

type RowContext = {
  labels: Labels;
  showOwner: boolean;
  /** Typed entries a scanned receipt seems to repeat, with its shop. */
  duplicates: ReadonlyMap<string, string>;
  swiped: SwipedRow;
  onSwipe: (row: SwipedRow) => void;
  onDelete: (entry: Entry) => void;
};

const openEntry = (id: string) => router.push({ pathname: '/money/entry', params: { id } });
const openReceipt = (id: string) =>
  router.push({ pathname: '/wallet/receipt/[id]', params: { id } });

/** "Today", "Yesterday" or the date; a day still to come says it is planned. */
function dayTitle(date: string, today: string, formatDate: (date: string) => string): string {
  if (date === today) return 'Today';
  if (date === addDays(today, -1)) return 'Yesterday';
  return date > today ? `Planned · ${formatDate(date)}` : formatDate(date);
}

/** One day of the month: its date and net, then its entries, a receipt's lines as one row. */
export function Day({
  day,
  today,
  ...context
}: { day: DayGroup<Entry>; today: string } & RowContext) {
  const formatDate = useFormatDate();
  const net = `${day.net > 0 ? '+' : ''}${formatExact(day.net)}`;
  return (
    <View style={styles.day} testID={`money-day-${day.date}`}>
      <View style={styles.dayTop}>
        <ThemedText type="listHeader" role="heading">
          {dayTitle(day.date, today, formatDate)}
        </ThemedText>
        {day.entries.length > 1 ? (
          <ThemedText type="listHeader" aria-label={`Net ${net}`} testID={`money-net-${day.date}`}>
            {net}
          </ThemedText>
        ) : null}
      </View>
      <GlassSurface kind="glass" blur={false} radius={Layout.radius.row} style={styles.rows}>
        {collapseReceipts(day.entries).map((row) =>
          row.kind === 'receipt' ? (
            <ReceiptRow key={row.receiptId} group={row} {...context} />
          ) : (
            <SwipedEntry key={row.entry.id} entry={row.entry} {...context} />
          ),
        )}
      </GlassSurface>
    </View>
  );
}

/** An entry with Repeat and Delete behind it; a receipt's line has neither, it follows Wallet. */
function SwipedEntry({ entry, ...context }: { entry: Entry } & RowContext) {
  const { labels, swiped, onSwipe, onDelete } = context;
  if (receiptIdOf(entry.sourceRef)) return <EntryRow entry={entry} {...context} />;
  return (
    <SwipeRow
      open={swiped?.id === entry.id ? swiped.side : null}
      onOpenChange={(side) => onSwipe(side ? { id: entry.id, side } : null)}
      onEdit={() => router.push({ pathname: '/money/entry', params: { copy: entry.id } })}
      editLabel="Repeat"
      editIcon={{ ios: 'repeat', android: 'repeat', web: 'repeat' }}
      onArchive={() => onDelete(entry)}
      archiveLabel="Delete"
      enabled
      name={entryTitle(entry, labels)}
      testID={`money-swipe-${entry.id}`}>
      {(actions) => <EntryRow entry={entry} actions={actions} {...context} />}
    </SwipeRow>
  );
}

function EntryRow({
  entry,
  actions,
  labels,
  showOwner,
  duplicates,
  indented = false,
}: {
  entry: Entry;
  actions?: SwipeRowActions;
  /** A line under its receipt. */
  indented?: boolean;
} & Pick<RowContext, 'labels' | 'showOwner' | 'duplicates'>) {
  const ripple = useRipple();
  const { text, moneyIn } = entryAmount(entry);
  const receipt = receiptIdOf(entry.sourceRef) !== null;
  const category = labels.categories.get(entry.categoryId ?? '');
  const title = entry.itemName ?? entryTitle(entry, labels);
  const subtitle = (
    indented && entry.itemName
      ? [category ?? 'No category']
      : [
          showOwner ? ownerName(entry, labels) : null,
          entry.itemName ? category : null,
          receipt ? 'Wallet' : null,
          entry.note,
        ]
  )
    .filter(Boolean)
    .join(' · ');
  const twin = duplicates.get(entry.id);
  const warning = twin === undefined ? null : `Same amount as the scanned ${twin} receipt`;
  return (
    <Pressable
      role="button"
      aria-label={[title, text, moneyIn ? 'money in' : null, subtitle, warning]
        .filter(Boolean)
        .join(', ')}
      {...actions}
      onPress={() => openEntry(entry.id)}
      android_ripple={ripple}
      testID={`money-entry-${entry.id}`}
      style={({ pressed }) => [styles.entry, indented && styles.indented, pressFade(pressed)]}>
      <View style={styles.text}>
        <ThemedText>{title}</ThemedText>
        {subtitle ? (
          <ThemedText type="footnote" themeColor="textTertiary">
            {subtitle}
          </ThemedText>
        ) : null}
        {warning ? (
          <ThemedText
            type="footnote"
            themeColor="danger"
            testID={`money-entry-duplicate-${entry.id}`}>
            {warning}
          </ThemedText>
        ) : null}
      </View>
      <View style={styles.amounts}>
        <ThemedText themeColor={moneyIn ? 'accentText' : 'text'}>{text}</ThemedText>
        {entry.currency !== 'RSD' ? (
          <ThemedText type="footnote" themeColor="textTertiary">
            {formatExact(entry.amountRsdMinor)}
          </ThemedText>
        ) : null}
      </View>
    </Pressable>
  );
}

/** A scanned receipt: the shop and the total; a tap shows its lines. */
function ReceiptRow({ group, ...context }: { group: ReceiptGroup<Entry> } & RowContext) {
  const theme = useTheme();
  const ripple = useRipple();
  const [open, setOpen] = useState(false);
  const { labels, showOwner } = context;
  const first = group.lines[0];
  const { text, moneyIn } = entryAmount({
    kind: 'expense',
    space: 'private',
    amountMinor: group.totalRsdMinor,
    currency: 'RSD',
  });
  const filed = new Set(group.lines.map((line) => line.categoryId));
  const category = filed.size === 1 ? labels.categories.get(first?.categoryId ?? '') : undefined;
  const subtitle = [
    showOwner && first ? ownerName(first, labels) : null,
    'Wallet',
    `${group.lines.length} items`,
    category,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <View>
      <Pressable
        role="button"
        aria-label={[group.shop, text, moneyIn ? 'money in' : null, subtitle]
          .filter(Boolean)
          .join(', ')}
        aria-expanded={open}
        onPress={() => setOpen(!open)}
        android_ripple={ripple}
        testID={`money-receipt-${group.receiptId}`}
        style={({ pressed }) => [styles.entry, pressFade(pressed)]}>
        <View style={styles.text}>
          <ThemedText>{group.shop}</ThemedText>
          <ThemedText type="footnote" themeColor="textTertiary">
            {subtitle}
          </ThemedText>
        </View>
        <ThemedText themeColor={moneyIn ? 'accentText' : 'text'}>{text}</ThemedText>
        <Icon
          name={
            open
              ? { ios: 'chevron.up', android: 'expand_less', web: 'expand_less' }
              : { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' }
          }
          size={Layout.listRow.icon.glyph}
          tintColor={theme.textTertiary}
        />
      </Pressable>
      {open ? (
        <>
          {group.lines.map((line) => (
            <EntryRow key={line.id} entry={line} indented {...context} />
          ))}
          <View style={styles.indented}>
            <TextButton
              label="Open receipt"
              align="start"
              onPress={() => openReceipt(group.receiptId)}
              testID={`money-receipt-open-${group.receiptId}`}
            />
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  day: { gap: Layout.labelGap },
  dayTop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: Spacing.three,
  },
  rows: { paddingHorizontal: Spacing.three },
  // Wraps at large text sizes, so the amount goes under the title instead of squeezing it.
  entry: {
    minHeight: Layout.minTouchAndroid,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    paddingVertical: Spacing.two,
  },
  indented: { paddingStart: Spacing.three },
  text: { flex: 1 },
  amounts: { flexShrink: 0, maxWidth: '50%', alignItems: 'flex-end' },
});
