import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { SaveButton } from '@/components/ui/save-button';
import { Spacing } from '@/constants/theme';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { formatExact } from '@/utils/amount';

import { type Person, type SplitState, useRenamePerson, useSplitState } from '../../data/queries';
import { withMe, debts } from '../../domain/balances';
import { saveErrorText } from '../../domain/errors';
import { ledgerOf } from '../../domain/overview';
import { Field, Group } from '../components/fields';
import { Gate } from '../components/gate';
import { ListRow } from '../components/rows';
import { SplitScreen } from '../components/split-screen';

/** One person: where I stand with them in every group, and their name. */
export function SplitPerson({ id }: { id: string }) {
  const state = useSplitState();
  const person = state.data?.people.find((p) => p.id === id);
  if (!state.data || !person) {
    return (
      <SplitScreen id="split-person" title="Person">
        <Gate queries={[state]} id="split-person">
          <EmptyState title="This person is gone" testID="split-person-missing" />
        </Gate>
      </SplitScreen>
    );
  }
  return <PersonBody key={person.id} data={state.data} person={person} />;
}

function PersonBody({ data, person }: { data: SplitState; person: Person }) {
  const rename = useRenamePerson();
  const guard = useSubmitGuard();
  const [name, setName] = useState(person.name);
  const [error, setError] = useState<string | null>(null);
  const me = data.me?.id ?? '';
  const groups = data.groups.filter((g) => g.members.includes(person.id));
  const rows = groups.map((g) => ({
    group: g,
    balance: withMe(debts(ledgerOf(g, data.expenses, data.payments)), me).get(person.id) ?? 0,
  }));
  const byCurrency = new Map<string, number>();
  for (const { group, balance } of rows) {
    byCurrency.set(group.currency, (byCurrency.get(group.currency) ?? 0) + balance);
  }
  const open = [...byCurrency].filter(([, v]) => v !== 0);

  const submit = () => {
    if (!name.trim()) return setError('Enter a name.');
    setError(null);
    // The screen stays open after a rename, so the guard opens again either way.
    guard((release) =>
      rename.mutate(
        { id: person.id, name },
        { onError: (e) => setError(saveErrorText(e)), onSettled: release },
      ),
    );
  };

  return (
    <SplitScreen
      id="split-person"
      title={person.isMe ? 'You' : person.name}
      trailing={
        <SaveButton onPress={submit} disabled={rename.isPending} testID="split-person-save" />
      }>
      {person.isMe ? null : (
        <View style={styles.summary} testID="split-person-summary">
          {open.length === 0 ? (
            <ThemedText type="headline">All settled up</ThemedText>
          ) : (
            open.map(([currency, v]) => (
              <ThemedText
                key={currency}
                type="headline"
                themeColor={v > 0 ? 'accentText' : 'danger'}>
                {v > 0
                  ? `${person.name} owes you ${formatExact(v, currency)}`
                  : `You owe ${person.name} ${formatExact(-v, currency)}`}
              </ThemedText>
            ))
          )}
        </View>
      )}
      <Group title="Name">
        <Field
          label="Name"
          value={name}
          onChangeText={setName}
          autoCapitalize="words"
          testID="split-person-name"
        />
      </Group>
      {error ? (
        <ThemedText themeColor="danger" role="alert" testID="split-person-error">
          {error}
        </ThemedText>
      ) : null}
      {!person.isMe && rows.length > 0 ? (
        <Group title="Groups">
          {rows.map(({ group, balance }) => (
            <ListRow
              key={group.id}
              title={group.name}
              value={balance === 0 ? 'Settled' : formatExact(Math.abs(balance), group.currency)}
              valueNote={balance > 0 ? 'owes you' : balance < 0 ? 'you owe' : undefined}
              valueColor={balance > 0 ? 'accentText' : balance < 0 ? 'danger' : 'textTertiary'}
              onPress={() => router.push({ pathname: '/split/group', params: { id: group.id } })}
              testID={`split-person-group-${group.id}`}
            />
          ))}
        </Group>
      ) : null}
    </SplitScreen>
  );
}

const styles = StyleSheet.create({
  summary: { gap: Spacing.one },
});
