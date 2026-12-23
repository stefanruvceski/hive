import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { Field, Group } from '@/components/ui/form-fields';
import { ModuleScreen } from '@/components/ui/module-screen';
import { PrimaryButton } from '@/components/ui/primary-button';
import { QueryGate } from '@/components/ui/query-gate';
import { SaveButton } from '@/components/ui/save-button';
import { shareText } from '@/components/ui/share-text';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';
import { Spacing } from '@/constants/theme';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { formatExact } from '@/utils/amount';

import { type Person, type SplitState, useRenamePerson, useSplitState } from '../../data/queries';
import { saveErrorText } from '../../domain/errors';
import { myDebts, peopleOf } from '../../domain/overview';
import { groupsOf } from '../../domain/people';
import { balanceLine } from '../components/debt-line';
import { ListRow } from '../components/rows';
import { useLastSeen } from '../components/use-last-seen';
import { ManagePerson } from './components/manage-person';

/** One person: where I stand with them in every group, settling up, and their name. */
export function SplitPerson({ id }: { id: string }) {
  const state = useSplitState();
  const person = useLastSeen(
    id,
    state.data?.people.find((p) => p.id === id),
  );
  if (!state.data || !person) {
    return (
      <ModuleScreen id="split-person" title="Person" scrolls={false}>
        <QueryGate queries={[state]} id="split-person">
          <EmptyState title="This person is gone" testID="split-person-missing" />
        </QueryGate>
      </ModuleScreen>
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
  const groups = groupsOf(person.id, data.groups, data);
  const mine = myDebts(groups, data.expenses, data.payments, me);
  // Archived groups are left out of every total; their row still says what is open in them.
  const live = groups.filter((g) => !g.archivedAt);
  const open = [...(peopleOf(live, mine).get(person.id) ?? [])].filter(([, v]) => v !== 0);

  const submit = () => {
    if (!name.trim()) return setError('Enter a name.');
    setError(null);
    // The screen stays open after a rename, so the guard opens again either way.
    guard((release) =>
      rename.mutate(
        { id: person.id, name },
        {
          onSuccess: () => showSnackbar({ message: 'Name saved' }),
          onError: (e) => setError(saveErrorText(e)),
          onSettled: release,
        },
      ),
    );
  };

  // Written for the person who gets it: "I" is whoever sends it.
  const share = () =>
    shareText(
      open
        .map(([currency, v]) =>
          v > 0
            ? `${person.name} owes me ${formatExact(v, currency)}`
            : `I owe ${person.name} ${formatExact(-v, currency)}`,
        )
        .join('\n'),
    );

  return (
    <ModuleScreen
      id="split-person"
      title={person.isMe ? 'You' : person.name}
      error={error}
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
          {open.length > 0 ? (
            <TextButton
              label="Share balance"
              align="start"
              onPress={share}
              testID="split-person-share"
            />
          ) : null}
        </View>
      )}
      {!person.isMe && groups.length > 0 ? (
        <Group title="Groups">
          {groups.map((group) => {
            const balance = mine.get(group.id)?.get(person.id) ?? 0;
            const [fromId, toId] = balance > 0 ? [person.id, me] : [me, person.id];
            return (
              <View key={group.id}>
                <ListRow
                  title={group.name}
                  subtitle={group.archivedAt ? 'Archived' : undefined}
                  {...balanceLine(balance, group.currency, ['owes you', 'you owe'])}
                  onPress={() =>
                    router.push({ pathname: '/split/group', params: { id: group.id } })
                  }
                  testID={`split-person-group-${group.id}`}
                />
                {balance === 0 ? null : (
                  <View style={styles.settle}>
                    <PrimaryButton
                      label="Settle up"
                      size="compact"
                      onPress={() =>
                        router.push({
                          pathname: '/split/settle',
                          params: {
                            groupId: group.id,
                            fromId,
                            toId,
                            amount: String(Math.abs(balance)),
                          },
                        })
                      }
                      testID={`split-person-settle-${group.id}`}
                    />
                  </View>
                )}
              </View>
            );
          })}
        </Group>
      ) : null}
      <Group>
        <Field
          label="Name"
          value={name}
          onChangeText={setName}
          autoCapitalize="words"
          returnKeyType="done"
          onSubmitEditing={submit}
          testID="split-person-name"
        />
      </Group>
      {person.isMe ? null : (
        <ManagePerson
          data={data}
          person={person}
          inGroups={groups.length > 0}
          guard={guard}
          onError={setError}
        />
      )}
    </ModuleScreen>
  );
}

const styles = StyleSheet.create({
  summary: { gap: Spacing.one },
  settle: { alignItems: 'flex-end', paddingVertical: Spacing.two },
});
