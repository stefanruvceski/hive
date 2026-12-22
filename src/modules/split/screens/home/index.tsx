import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Group } from '@/components/ui/form-fields';
import { GlassButton } from '@/components/ui/glass-button';
import { GlassSurface } from '@/components/ui/glass-surface';
import { KeyboardAvoider } from '@/components/ui/keyboard-avoider';
import { QueryGate } from '@/components/ui/query-gate';
import { Wallpaper } from '@/components/ui/wallpaper';
import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';
import { formatExact } from '@/utils/amount';
import { goBack } from '@/utils/navigation';

import { type SplitState, useSplitState } from '../../data/queries';
import { balanceIn, myDebts, peopleOf, totalsOf } from '../../domain/overview';
import { namesOf } from '../../domain/people';
import { balanceLine, personLine } from '../components/debt-line';
import { ListRow } from '../components/rows';
import { FirstRun } from './components/first-run';

const openGroup = (id: string) => router.push({ pathname: '/split/group', params: { id } });

/** Split's entry screen: what I'm owed and owe, my groups and the people I share with. */
export function SplitHome() {
  const state = useSplitState();
  const groups = state.data?.groups ?? [];
  return (
    <Wallpaper style={styles.container} testID="split-screen">
      <SafeAreaView edges={['top', 'right', 'left']} style={styles.container}>
        <KeyboardAvoider>
          <View style={[styles.header, styles.width]}>
            <GlassButton
              icon={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }}
              label="Back"
              onPress={() => goBack()}
              testID="split-back"
            />
            <View style={styles.actions}>
              {groups.length > 0 ? (
                <GlassButton
                  icon={{ ios: 'person.3', android: 'group_add', web: 'group_add' }}
                  label="New group"
                  onPress={() => router.push('/split/group-settings')}
                  testID="split-add-group"
                />
              ) : null}
              {/* An expense needs a group in use. */}
              {groups.some((g) => !g.archivedAt) ? (
                <GlassButton
                  icon={{ ios: 'plus', android: 'add', web: 'add' }}
                  label="Add expense"
                  onPress={() => router.push('/split/expense')}
                  testID="split-add-expense"
                />
              ) : null}
            </View>
          </View>
          <SplitContent state={state} />
        </KeyboardAvoider>
      </SafeAreaView>
    </Wallpaper>
  );
}

function SplitContent({ state }: { state: ReturnType<typeof useSplitState> }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      keyboardDismissMode="on-drag"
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
      <QueryGate queries={[state]} id="split">
        {state.data ? <Overview data={state.data} /> : null}
      </QueryGate>
    </ScrollView>
  );
}

function Overview({ data }: { data: SplitState }) {
  const me = data.me;
  if (!me || data.groups.length === 0) return <FirstRun onReady={openGroup} />;
  const live = data.groups.filter((g) => !g.archivedAt);
  const archived = data.groups.filter((g) => g.archivedAt);
  const mine = myDebts(data.groups, data.expenses, data.payments, me.id);
  const totals = totalsOf(live, mine);
  // Like the totals, only over groups in use: an archived one shows its own balance on its row.
  const people = peopleOf(live, mine);
  const name = namesOf(data.people);
  const others = data.people.filter((p) => !p.isMe);
  const inGroups = new Set(data.groups.flatMap((g) => g.members));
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
        {live.map((g) => (
          <ListRow
            key={g.id}
            title={g.name}
            subtitle={g.members.map(name).join(', ')}
            {...balanceLine(balanceIn(mine, g.id), g.currency, ['you are owed', 'you owe'])}
            onPress={() => openGroup(g.id)}
            testID={`split-group-${g.id}`}
          />
        ))}
        {archived.length > 0 ? (
          <ThemedText type="footnote" themeColor="textTertiary" testID="split-archived">
            {archived.length === 1 ? '1 archived group' : `${archived.length} archived groups`}
          </ThemedText>
        ) : null}
        {/* Archived groups stay reachable: open one to see its history or unarchive it. */}
        {archived.map((g) => {
          const balance = balanceIn(mine, g.id);
          return (
            <ListRow
              key={g.id}
              title={g.name}
              subtitle={balance === 0 ? 'Archived' : 'Archived, not in your totals'}
              {...balanceLine(balance, g.currency, ['you are owed', 'you owe'])}
              onPress={() => openGroup(g.id)}
              testID={`split-group-${g.id}`}
            />
          );
        })}
      </Group>
      {others.length > 0 ? (
        <Group title="People">
          {others.map((p) => (
            <ListRow
              key={p.id}
              title={p.name}
              subtitle={inGroups.has(p.id) ? undefined : 'In no group'}
              {...personLine(people.get(p.id) ?? new Map<string, number>())}
              onPress={() => router.push({ pathname: '/split/person', params: { id: p.id } })}
              testID={`split-person-${p.id}`}
            />
          ))}
        </Group>
      ) : null}
    </>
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
  totals: { flexDirection: 'row', flexWrap: 'wrap', padding: Spacing.three, gap: Spacing.three },
  total: { flexGrow: 1, flexShrink: 1, flexBasis: '40%', gap: Spacing.half },
});
