import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { GlassButton } from '@/components/ui/glass-button';
import { PrimaryButton } from '@/components/ui/primary-button';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { Layout, Spacing } from '@/constants/theme';
import { formatExact } from '@/utils/amount';

import {
  type Expense,
  type Group as SplitGroupRow,
  type Payment,
  type SplitState,
  useSetSimplify,
  useSplitState,
} from '../../data/queries';
import { debts, transfersSaved } from '../../domain/balances';
import { monthLabel, shortDay } from '../../domain/dates';
import { byMonth, categoryEmoji, ledgerOf } from '../../domain/overview';
import { converted, groupAmount, shares } from '../../domain/splits';
import { Group } from '../components/fields';
import { Gate } from '../components/gate';
import { ListRow } from '../components/rows';
import { SplitScreen } from '../components/split-screen';

/** One group: who owes whom (simplified or pair by pair), settle up, and everything added. */
export function SplitGroup({ id }: { id: string }) {
  const state = useSplitState();
  const group = state.data?.groups.find((g) => g.id === id);
  return (
    <SplitScreen
      id="split-group"
      title={group?.name ?? 'Group'}
      trailing={
        group ? (
          <View style={styles.actions}>
            <GlassButton
              icon={{ ios: 'gearshape', android: 'settings', web: 'settings' }}
              label="Group settings"
              onPress={() =>
                router.push({ pathname: '/split/group-settings', params: { id: group.id } })
              }
              testID="split-group-settings"
            />
            <GlassButton
              icon={{ ios: 'plus', android: 'add', web: 'add' }}
              label="Add expense"
              onPress={() =>
                router.push({ pathname: '/split/expense', params: { groupId: group.id } })
              }
              testID="split-group-add"
            />
          </View>
        ) : null
      }>
      <Gate queries={[state]} id="split-group">
        {state.data && group ? (
          <GroupBody data={state.data} group={group} />
        ) : (
          <EmptyState title="This group is gone" testID="split-group-missing" />
        )}
      </Gate>
    </SplitScreen>
  );
}

function GroupBody({ data, group }: { data: SplitState; group: SplitGroupRow }) {
  const setSimplify = useSetSimplify();
  const ledger = ledgerOf(group, data.expenses, data.payments);
  const open = debts(ledger);
  const saved = transfersSaved(ledger);
  const names = new Map(data.people.map((p) => [p.id, p.isMe ? 'You' : p.name]));
  const name = (id: string) => names.get(id) ?? '?';
  const expenses = data.expenses.filter((e) => e.groupId === group.id);
  const payments = data.payments.filter((p) => p.groupId === group.id);
  const activity = byMonth<Activity>([
    ...expenses.map((e) => ({ kind: 'expense' as const, date: e.date, createdAt: e.createdAt, e })),
    ...payments.map((p) => ({ kind: 'payment' as const, date: p.date, createdAt: p.createdAt, p })),
  ]);

  return (
    <>
      <Group title="Who owes whom">
        {open.length === 0 ? (
          <ThemedText themeColor="textSecondary" testID="split-group-settled">
            {expenses.length === 0 ? 'Nothing added yet.' : 'All settled up.'}
          </ThemedText>
        ) : (
          open.map((d) => (
            <View key={`${d.fromId}-${d.toId}`} style={styles.debt}>
              <View style={styles.debtText}>
                <ThemedText testID={`split-debt-${d.fromId}-${d.toId}`}>
                  {`${name(d.fromId)} → ${name(d.toId)}`}
                </ThemedText>
                <ThemedText type="headline">{formatExact(d.amount, group.currency)}</ThemedText>
              </View>
              <PrimaryButton
                label="Settle up"
                size="compact"
                onPress={() =>
                  router.push({
                    pathname: '/split/settle',
                    params: {
                      groupId: group.id,
                      fromId: d.fromId,
                      toId: d.toId,
                      amount: String(d.amount),
                    },
                  })
                }
                testID={`split-settle-${d.fromId}-${d.toId}`}
              />
            </View>
          ))
        )}
        {group.members.length > 2 || saved > 0 || !group.simplify ? (
          <View style={styles.simplify}>
            <View style={styles.debtText}>
              <ThemedText>Simplify debts</ThemedText>
              <ThemedText type="footnote" themeColor="textTertiary" testID="split-simplify-note">
                {saved > 0
                  ? `${saved === 1 ? '1 transfer' : `${saved} transfers`} fewer: if A owes B and B owes C, A pays C.`
                  : 'Fewest transfers: if A owes B and B owes C, A pays C.'}
              </ThemedText>
            </View>
            <ToggleSwitch
              value={group.simplify}
              onValueChange={(simplify) => setSimplify.mutate({ groupId: group.id, simplify })}
              label="Simplify debts"
              testID="split-simplify"
            />
          </View>
        ) : null}
      </Group>
      {activity.length === 0 ? (
        <EmptyState
          title="No expenses yet"
          description="Add what someone paid and choose how to split it."
          action={
            <PrimaryButton
              label="Add expense"
              onPress={() =>
                router.push({ pathname: '/split/expense', params: { groupId: group.id } })
              }
              testID="split-group-empty-add"
            />
          }
          testID="split-group-empty"
        />
      ) : (
        activity.map(([month, list]) => (
          <Group key={month} title={monthLabel(month)}>
            {list.map((a) =>
              a.kind === 'expense' ? (
                <ExpenseRow key={a.e.id} e={a.e} group={group} name={name} me={data.me?.id} />
              ) : (
                <ListRow
                  key={a.p.id}
                  leading="💸"
                  title={`${name(a.p.fromId)} paid ${name(a.p.toId)}`}
                  subtitle={[shortDay(a.p.date), a.p.note].filter(Boolean).join(' · ')}
                  value={formatExact(a.p.amountMinor, group.currency)}
                  valueColor="textSecondary"
                  onPress={() =>
                    router.push({
                      pathname: '/split/settle',
                      params: { groupId: group.id, id: a.p.id },
                    })
                  }
                  testID={`split-payment-${a.p.id}`}
                />
              ),
            )}
          </Group>
        ))
      )}
    </>
  );
}

type Activity =
  | { kind: 'expense'; date: string; createdAt: string; e: Expense }
  | { kind: 'payment'; date: string; createdAt: string; p: Payment };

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
  const mine = me
    ? (converted(e, e.paidBy)[me] ?? 0) - (converted(e, shares(e, group.members))[me] ?? 0)
    : 0;
  return (
    <ListRow
      leading={categoryEmoji(e.category)}
      title={e.title}
      subtitle={`${shortDay(e.date)} · ${paid} ${formatExact(e.amountMinor, e.currency)}`}
      value={
        mine === 0
          ? formatExact(groupAmount(e), group.currency)
          : formatExact(Math.abs(mine), group.currency)
      }
      valueNote={mine > 0 ? 'you lent' : mine < 0 ? 'you borrowed' : 'not involved'}
      valueColor={mine > 0 ? 'accentText' : mine < 0 ? 'danger' : 'textTertiary'}
      onPress={() =>
        router.push({ pathname: '/split/expense', params: { groupId: group.id, id: e.id } })
      }
      testID={`split-expense-${e.id}`}
    />
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', gap: Spacing.two },
  debt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.one,
  },
  debtText: { flex: 1, gap: Spacing.half },
  simplify: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    minHeight: Layout.minTouchAndroid,
  },
});
