import { router } from 'expo-router';
import { useState } from 'react';
import { SectionList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { Field, Group } from '@/components/ui/form-fields';
import { GlassSurface } from '@/components/ui/glass-surface';
import { PrimaryButton } from '@/components/ui/primary-button';
import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';
import { formatExact } from '@/utils/amount';

import { ArchivedNotice } from './archived-notice';
import { Debts } from './debts';
import type { Expense, Group as SplitGroupRow, Payment, SplitState } from '../../../data/queries';
import { monthLabel, shortDay } from '../../../domain/dates';
import {
  type Activity,
  activityOf,
  categoryEmoji,
  groupBy,
  ledgerOf,
  matches,
  myPart,
  spent,
} from '../../../domain/overview';
import { namesOf } from '../../../domain/people';
import { groupAmount } from '../../../domain/splits';
import { ListRow } from '../../components/rows';

/** Below this many rows everything is on one or two screens and a search field only adds noise. */
const SEARCH_FROM = 10;

type Row = Activity<Expense, Payment>;

/** Everything in a group. The history can be years long, so only the rows on screen are drawn. */
export function GroupBody({ data, group }: { data: SplitState; group: SplitGroupRow }) {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const me = data.me?.id;
  const name = namesOf(data.people);
  const ledger = ledgerOf(group, data.expenses, data.payments);
  const expenses = data.expenses.filter((e) => e.groupId === group.id);
  const payments = data.payments.filter((p) => p.groupId === group.id);
  const activity = activityOf(expenses, payments);
  const found = activity.filter((a) => matches(query, textsOf(a, name)));
  const sections = [...groupBy(found, (a) => a.row.date.slice(0, 7))].map(([month, rows]) => ({
    title: monthLabel(month),
    total: rows.reduce((sum, a) => (a.kind === 'expense' ? sum + groupAmount(a.row) : sum), 0),
    data: rows,
  }));
  const { total, mine } = spent(expenses, group.members, me);

  return (
    <SectionList
      sections={sections}
      keyExtractor={(a) => `${a.kind}-${a.row.id}`}
      renderItem={({ item }) => <ActivityRow activity={item} group={group} name={name} me={me} />}
      renderSectionHeader={({ section }) => (
        <View style={styles.month}>
          <ThemedText type="listHeader" role="heading" style={styles.flex}>
            {section.title}
          </ThemedText>
          <ThemedText type="footnote" themeColor="textTertiary">
            {formatExact(section.total, group.currency)}
          </ThemedText>
        </View>
      )}
      ItemSeparatorComponent={Separator}
      stickySectionHeadersEnabled={false}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.five }]}
      ListHeaderComponent={
        <View style={styles.header}>
          {group.archivedAt ? <ArchivedNotice groupId={group.id} /> : null}
          <Debts
            group={group}
            ledger={ledger}
            name={name}
            me={me}
            nothingYet={activity.length === 0}
          />
          {expenses.length > 0 ? (
            <Group title="Spent">
              <ListRow
                title="All together"
                value={formatExact(total, group.currency)}
                testID="split-group-total"
              />
              <ListRow
                title="Your part"
                value={formatExact(mine, group.currency)}
                testID="split-group-mine"
              />
            </Group>
          ) : null}
          {activity.length >= SEARCH_FROM ? (
            <Group>
              <Field
                label="Search"
                value={query}
                onChangeText={setQuery}
                placeholder="Name, note, person or category"
                autoCorrect={false}
                returnKeyType="search"
                testID="split-group-search"
              />
            </Group>
          ) : null}
        </View>
      }
      ListEmptyComponent={
        activity.length > 0 ? (
          <ThemedText themeColor="textSecondary" testID="split-group-search-empty">
            Nothing found.
          </ThemedText>
        ) : (
          <EmptyState
            title="No expenses yet"
            description="Add what someone paid and choose how to split it."
            action={
              group.archivedAt ? null : (
                <PrimaryButton
                  label="Add expense"
                  onPress={() =>
                    router.push({ pathname: '/split/expense', params: { groupId: group.id } })
                  }
                  testID="split-group-empty-add"
                />
              )
            }
            testID="split-group-empty"
          />
        )
      }
      testID="split-group-content"
    />
  );
}

/** What a search looks through. */
function textsOf(a: Row, name: (id: string) => string): string[] {
  return a.kind === 'expense'
    ? [a.row.title, a.row.note, a.row.category, ...Object.keys(a.row.paidBy).map(name)]
    : [a.row.note, name(a.row.fromId), name(a.row.toId)];
}

function Separator() {
  return <View style={styles.separator} />;
}

function ActivityRow({
  activity,
  group,
  name,
  me,
}: {
  activity: Row;
  group: SplitGroupRow;
  name: (id: string) => string;
  me: string | undefined;
}) {
  return (
    <GlassSurface kind="glass" blur={false} radius={Layout.radius.row} style={styles.row}>
      {activity.kind === 'expense' ? (
        <ExpenseRow e={activity.row} group={group} name={name} me={me} />
      ) : (
        <PaymentRow p={activity.row} group={group} name={name} />
      )}
    </GlassSurface>
  );
}

function PaymentRow({
  p,
  group,
  name,
}: {
  p: Payment;
  group: SplitGroupRow;
  name: (id: string) => string;
}) {
  return (
    <ListRow
      leading="💸"
      title={`${name(p.fromId)} paid ${name(p.toId)}`}
      subtitle={[shortDay(p.date), p.note].filter(Boolean).join(' · ')}
      value={formatExact(p.amountMinor, group.currency)}
      valueColor="textSecondary"
      onPress={() =>
        router.push({ pathname: '/split/settle', params: { groupId: group.id, id: p.id } })
      }
      testID={`split-payment-${p.id}`}
    />
  );
}

const partNotes = {
  lent: 'you lent',
  borrowed: 'you borrowed',
  even: 'your own part',
  none: 'not involved',
} as const;

const partColors = {
  lent: 'accentText',
  borrowed: 'danger',
  even: 'textTertiary',
  none: 'textTertiary',
} as const;

function ExpenseRow({
  e,
  group,
  name,
  me,
}: {
  e: Expense;
  group: SplitGroupRow;
  name: (id: string) => string;
  me: string | undefined;
}) {
  const payers = Object.keys(e.paidBy);
  const paid =
    payers.length === 1 ? `${name(payers[0] ?? '')} paid` : `${payers.length} people paid`;
  const part = me
    ? myPart(e, group.members, me)
    : ({ kind: 'none', amount: groupAmount(e) } as const);
  return (
    <ListRow
      leading={categoryEmoji(e.category)}
      title={e.title}
      subtitle={[
        shortDay(e.date),
        `${paid} ${formatExact(e.amountMinor, e.currency)}`,
        ...(e.repeat ? ['repeats'] : []),
      ].join(' · ')}
      value={formatExact(part.amount, group.currency)}
      valueNote={partNotes[part.kind]}
      valueColor={partColors[part.kind]}
      onPress={() =>
        router.push({ pathname: '/split/expense', params: { groupId: group.id, id: e.id } })
      }
      testID={`split-expense-${e.id}`}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Layout.screenMargin,
  },
  header: { gap: Layout.sectionGap },
  month: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.two,
    paddingTop: Layout.sectionGap,
    paddingBottom: Layout.labelGap,
  },
  row: { paddingHorizontal: Spacing.three, paddingVertical: Spacing.one },
  separator: { height: Spacing.two },
});
