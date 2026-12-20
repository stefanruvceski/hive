import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { GlassButton } from '@/components/ui/glass-button';
import { GlassSurface } from '@/components/ui/glass-surface';
import { PrimaryButton } from '@/components/ui/primary-button';
import { Wallpaper } from '@/components/ui/wallpaper';
import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { baseCurrency, currencies, formatExact } from '@/utils/amount';
import { goBack } from '@/utils/navigation';

import { type SplitState, useAddPartner, useSplitState } from '../../data/queries';
import { saveErrorText } from '../../domain/errors';
import { ledgerOf, myBalance, myTotals, withPeople } from '../../domain/overview';
import { Chips, Field, Group } from '../components/fields';
import { Gate } from '../components/gate';
import { ListRow } from '../components/rows';

const openGroup = (id: string) => router.push({ pathname: '/split/group', params: { id } });

/** Split's entry screen: what I'm owed and owe, my groups and the people I share with. */
export function SplitHome() {
  const state = useSplitState();
  const ready = (state.data?.groups.length ?? 0) > 0;
  return (
    <Wallpaper style={styles.container} testID="split-screen">
      <SafeAreaView edges={['top', 'right', 'left']} style={styles.container}>
        <View style={[styles.header, styles.width]}>
          <GlassButton
            icon={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }}
            label="Back"
            onPress={() => goBack()}
            testID="split-back"
          />
          {ready ? (
            <View style={styles.actions}>
              <GlassButton
                icon={{ ios: 'person.3', android: 'group_add', web: 'group_add' }}
                label="New group"
                onPress={() => router.push('/split/group-settings')}
                testID="split-add-group"
              />
              <GlassButton
                icon={{ ios: 'plus', android: 'add', web: 'add' }}
                label="Add expense"
                onPress={() => router.push('/split/expense')}
                testID="split-add-expense"
              />
            </View>
          ) : null}
        </View>
        <SplitContent state={state} />
      </SafeAreaView>
    </Wallpaper>
  );
}

function SplitContent({ state }: { state: ReturnType<typeof useSplitState> }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[
        styles.width,
        styles.content,
        { paddingBottom: insets.bottom + Spacing.five },
      ]}
      testID="split-content">
      <ThemedText type="title" role="heading" testID="split-title">
        Split
      </ThemedText>
      <Gate queries={[state]} id="split">
        {state.data ? <Overview data={state.data} /> : null}
      </Gate>
    </ScrollView>
  );
}

function Overview({ data }: { data: SplitState }) {
  const me = data.me;
  if (!me || data.groups.length === 0) return <FirstRun />;
  const live = data.groups.filter((g) => !g.archivedAt);
  const archivedGroups = data.groups.filter((g) => g.archivedAt);
  const archived = archivedGroups.length;
  const totals = myTotals(live, data.expenses, data.payments, me.id);
  const people = withPeople(data.groups, data.expenses, data.payments, me.id);
  const names = new Map(data.people.map((p) => [p.id, p.name]));
  const others = data.people.filter((p) => !p.isMe);
  const sum = (m: Map<string, number>) =>
    [...m].map(([currency, v]) => formatExact(v, currency)).join(' + ') || '0';
  return (
    <>
      <GlassSurface kind="glass" radius={Layout.radius.row} style={styles.totals}>
        <View style={styles.total} testID="split-owed">
          <ThemedText type="footnote" themeColor="textTertiary">
            You are owed
          </ThemedText>
          <ThemedText type="headline" themeColor="accentText">
            {sum(totals.owed)}
          </ThemedText>
        </View>
        <View style={styles.total} testID="split-owe">
          <ThemedText type="footnote" themeColor="textTertiary">
            You owe
          </ThemedText>
          <ThemedText type="headline" themeColor={totals.owe.size > 0 ? 'danger' : 'text'}>
            {sum(totals.owe)}
          </ThemedText>
        </View>
      </GlassSurface>
      <Group title="Groups">
        {live.map((g) => {
          const balance = myBalance(ledgerOf(g, data.expenses, data.payments), me.id);
          return (
            <ListRow
              key={g.id}
              title={g.name}
              subtitle={g.members.map((id) => names.get(id) ?? '?').join(', ')}
              value={balance === 0 ? 'Settled' : formatExact(Math.abs(balance), g.currency)}
              valueNote={balance > 0 ? 'you are owed' : balance < 0 ? 'you owe' : undefined}
              valueColor={balance > 0 ? 'accentText' : balance < 0 ? 'danger' : 'textTertiary'}
              onPress={() => openGroup(g.id)}
              testID={`split-group-${g.id}`}
            />
          );
        })}
        {archived > 0 ? (
          <ThemedText type="footnote" themeColor="textTertiary" testID="split-archived">
            {archived === 1 ? '1 archived group' : `${archived} archived groups`}
          </ThemedText>
        ) : null}
        {/* Archived groups stay reachable: open one to see its history or unarchive it. */}
        {archivedGroups.map((g) => (
          <ListRow
            key={g.id}
            title={g.name}
            subtitle="Archived"
            onPress={() => openGroup(g.id)}
            testID={`split-group-${g.id}`}
          />
        ))}
      </Group>
      {others.length > 0 ? (
        <Group title="People">
          {others.map((p) => {
            const byCurrency = [...(people.get(p.id) ?? new Map<string, number>())].filter(
              ([, v]) => v !== 0,
            );
            const owesMe = byCurrency.some(([, v]) => v > 0);
            const iOwe = byCurrency.some(([, v]) => v < 0);
            return (
              <ListRow
                key={p.id}
                title={p.name}
                value={
                  byCurrency.length === 0
                    ? 'Settled'
                    : byCurrency
                        .map(([currency, v]) => formatExact(Math.abs(v), currency))
                        .join(' + ')
                }
                valueNote={owesMe && !iOwe ? 'owes you' : iOwe && !owesMe ? 'you owe' : undefined}
                valueColor={
                  byCurrency.length === 0 ? 'textTertiary' : owesMe ? 'accentText' : 'danger'
                }
                onPress={() => router.push({ pathname: '/split/person', params: { id: p.id } })}
                testID={`split-person-${p.id}`}
              />
            );
          })}
        </Group>
      ) : null}
    </>
  );
}

/** No group yet: the one question that gets Split going. */
function FirstRun() {
  const add = useAddPartner();
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState<string>(baseCurrency);
  const [error, setError] = useState<string | null>(null);
  const guard = useSubmitGuard();
  const start = () => {
    if (!name.trim()) return setError('Enter their name.');
    setError(null);
    guard((release) =>
      add.mutate(
        { name, currency },
        {
          onSuccess: (id) => openGroup(id),
          onError: (e) => {
            release();
            setError(saveErrorText(e));
          },
        },
      ),
    );
  };
  return (
    <View style={styles.first} testID="split-first-run">
      <ThemedText type="headline" role="heading">
        Who do you share costs with?
      </ThemedText>
      <ThemedText themeColor="textSecondary">
        Add what each of you pays, split it any way you like, and see who owes whom. More people and
        groups (a trip, a flat) can come later.
      </ThemedText>
      <Group title="Their name">
        <Field
          label="Their name"
          value={name}
          onChangeText={setName}
          placeholder="Name"
          autoCapitalize="words"
          testID="split-first-name"
        />
      </Group>
      <Group title="Currency">
        <Chips
          options={currencies.map((c) => ({ value: c, label: c }))}
          value={currency}
          onChange={setCurrency}
          idPrefix="split-first-currency"
        />
      </Group>
      {error ? (
        <ThemedText themeColor="danger" role="alert" testID="split-first-error">
          {error}
        </ThemedText>
      ) : null}
      <PrimaryButton
        label="Start"
        onPress={start}
        disabled={add.isPending}
        testID="split-first-start"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  width: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Layout.screenMargin,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.two,
  },
  actions: { flexDirection: 'row', gap: Spacing.two },
  content: { gap: Layout.sectionGap },
  totals: { flexDirection: 'row', padding: Spacing.three, gap: Spacing.three },
  total: { flex: 1, gap: Spacing.half },
  first: { gap: Layout.sectionGap },
});
