import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { SaveButton } from '@/components/ui/save-button';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { Layout, Spacing } from '@/constants/theme';
import { baseCurrency, currencies } from '@/utils/amount';
import { goBack } from '@/utils/navigation';

import {
  type Group as SplitGroupRow,
  type Person,
  useArchiveGroup,
  useDeleteGroup,
  useSaveGroup,
  useSplitState,
} from '../../data/queries';
import { type GroupKind, groupKinds } from '../../data/schema';
import { saveErrorText } from '../../domain/errors';
import { inputsToValues, parseDefault, valuesToInputs } from '../../domain/expense-form';
import { Chips, Field, Group, MultiChips } from '../components/fields';
import { Gate } from '../components/gate';
import { SplitScreen } from '../components/split-screen';

const kindLabels: Record<GroupKind, string> = {
  couple: 'Two people',
  trip: 'Trip',
  home: 'Home',
  other: 'Other',
};

type DefaultChoice = 'none' | 'percent' | 'shares';
const defaultOptions = [
  { value: 'none', label: 'Equally' },
  { value: 'percent', label: 'Percent' },
  { value: 'shares', label: 'Shares' },
] as const;

/** Create a group or change one: people, currency, simplify, a default split, archive. */
export function SplitGroupSettings({ id }: { id?: string }) {
  const state = useSplitState();
  const title = id ? 'Group settings' : 'New group';
  const data = state.data;
  if (!data) {
    return (
      <SplitScreen id="split-group-settings" title={title}>
        <Gate queries={[state]} id="split-group-settings">
          {null}
        </Gate>
      </SplitScreen>
    );
  }
  const group = id ? data.groups.find((g) => g.id === id) : undefined;
  // Anyone an expense or payment of this group names stays in it: removing them would orphan
  // what they paid, owe or received.
  const used = new Set([
    ...data.expenses
      .filter((e) => e.groupId === id)
      .flatMap((e) => [
        ...Object.keys(e.paidBy),
        ...Object.keys(e.values),
        ...e.items.flatMap((item) => item.people),
      ]),
    ...data.payments.filter((p) => p.groupId === id).flatMap((p) => [p.fromId, p.toId]),
  ]);
  return (
    <SettingsForm
      title={title}
      group={group}
      people={data.people}
      hasExpenses={data.expenses.some((e) => e.groupId === id)}
      locked={used}
    />
  );
}

function SettingsForm({
  title,
  group,
  people,
  hasExpenses,
  locked,
}: {
  title: string;
  group?: SplitGroupRow;
  people: Person[];
  hasExpenses: boolean;
  locked: Set<string>;
}) {
  const save = useSaveGroup();
  const archive = useArchiveGroup();
  const remove = useDeleteGroup();
  const me = people.find((p) => p.isMe)?.id;
  const others = people.filter((p) => !p.isMe);
  const [name, setName] = useState(group?.name ?? '');
  const [kind, setKind] = useState<GroupKind>(group?.kind ?? 'trip');
  const [currency, setCurrency] = useState<string>(group?.currency ?? baseCurrency);
  const [memberIds, setMemberIds] = useState<string[]>(
    (group?.members ?? []).filter((m) => m !== me),
  );
  const [newName, setNewName] = useState('');
  const [newNames, setNewNames] = useState<string[]>([]);
  const [simplify, setSimplify] = useState(group?.simplify ?? true);
  const startDefault = group ? parseDefault(group.defaultValues, group.members) : null;
  const [defaultChoice, setDefaultChoice] = useState<DefaultChoice>(
    startDefault && (group?.defaultMethod === 'percent' || group?.defaultMethod === 'shares')
      ? group.defaultMethod
      : 'none',
  );
  const [defaultInputs, setDefaultInputs] = useState<Record<string, string>>(
    startDefault && group?.defaultMethod ? valuesToInputs(group.defaultMethod, startDefault) : {},
  );
  const [error, setError] = useState<string | null>(null);

  const label = (pid: string) =>
    pid === me ? 'You' : (people.find((p) => p.id === pid)?.name ?? '?');
  const members = [...(me ? [me] : []), ...memberIds];

  const addName = () => {
    const n = newName.trim();
    if (!n) return;
    setNewNames([...newNames, n]);
    setNewName('');
  };

  const submit = () => {
    const names = newName.trim() ? [...newNames, newName.trim()] : newNames;
    let defaults: Record<string, number> | null = null;
    if (defaultChoice !== 'none') {
      const values = inputsToValues(defaultChoice, members, new Set(), defaultInputs);
      if ('error' in values) return setError(values.error);
      const sum = Object.values(values.values).reduce((s, v) => s + v, 0);
      if (defaultChoice === 'percent' && Math.abs(sum - 100) > 0.01)
        return setError('The default percentages must add up to 100.');
      if (sum <= 0) return setError('Give someone a share in the default split.');
      defaults = values.values;
    }
    setError(null);
    save.mutate(
      {
        id: group?.id ?? null,
        name,
        kind,
        currency,
        simplify,
        memberIds,
        newNames: names,
        defaultMethod: defaultChoice === 'none' ? null : defaultChoice,
        defaultValues: defaults,
      },
      {
        onSuccess: (savedId) =>
          group ? goBack() : router.replace({ pathname: '/split/group', params: { id: savedId } }),
        onError: (e) => setError(saveErrorText(e)),
      },
    );
  };

  const confirmDelete = () => {
    if (!group) return;
    Alert.alert(
      `Delete ${group.name}?`,
      'Its expenses and payments are deleted too. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () =>
            remove.mutate(group.id, {
              onSuccess: () => router.dismissTo('/split'),
              onError: () => Alert.alert('Could not delete', 'Nothing was removed. Try again.'),
            }),
        },
      ],
    );
  };

  return (
    <SplitScreen
      id="split-group-settings"
      title={title}
      trailing={
        <SaveButton onPress={submit} disabled={save.isPending} testID="split-group-settings-save" />
      }>
      <Group title="Name">
        <Field
          label="Group name"
          value={name}
          onChangeText={setName}
          placeholder="Greece 2027, Flat…"
          autoCapitalize="sentences"
          testID="split-group-settings-name"
        />
      </Group>
      <Group title="Kind">
        <Chips
          options={groupKinds.map((k) => ({ value: k, label: kindLabels[k] }))}
          value={kind}
          onChange={setKind}
          idPrefix="split-group-settings-kind"
        />
      </Group>
      <Group title="Currency">
        {hasExpenses ? (
          <ThemedText themeColor="textSecondary" testID="split-group-settings-currency-locked">
            {`${currency} — fixed once the group has expenses.`}
          </ThemedText>
        ) : (
          <Chips
            options={currencies.map((c) => ({ value: c, label: c }))}
            value={currency}
            onChange={setCurrency}
            idPrefix="split-group-settings-currency"
          />
        )}
      </Group>
      <Group title="People">
        <ThemedText type="footnote" themeColor="textTertiary">
          You are always in your groups. People with expenses or payments here stay in.
        </ThemedText>
        {others.length > 0 ? (
          <MultiChips
            options={others.map((p) => ({
              value: p.id,
              label: locked.has(p.id) && memberIds.includes(p.id) ? `${p.name} 🔒` : p.name,
            }))}
            value={memberIds}
            onToggle={(pid) => {
              if (locked.has(pid) && memberIds.includes(pid)) return;
              setMemberIds(
                memberIds.includes(pid) ? memberIds.filter((m) => m !== pid) : [...memberIds, pid],
              );
            }}
            idPrefix="split-group-settings-member"
          />
        ) : null}
        {newNames.map((n, i) => (
          <View key={`${n}-${i}`} style={styles.row}>
            <ThemedText style={styles.flex}>{`${n} (new)`}</ThemedText>
            <Pressable
              role="button"
              aria-label={`Remove ${n}`}
              onPress={() => setNewNames(newNames.filter((_, j) => j !== i))}
              style={styles.tap}
              testID={`split-group-settings-new-${i}-remove`}>
              <ThemedText themeColor="danger">✕</ThemedText>
            </Pressable>
          </View>
        ))}
        <View style={styles.row}>
          <View style={styles.flex}>
            <Field
              label="Add a person"
              value={newName}
              onChangeText={setNewName}
              onEndEditing={addName}
              placeholder="Add a person"
              autoCapitalize="words"
              testID="split-group-settings-new-name"
            />
          </View>
          <Pressable
            role="button"
            aria-label="Add person"
            onPress={addName}
            style={styles.tap}
            testID="split-group-settings-new-add">
            <ThemedText themeColor="accentText">Add</ThemedText>
          </Pressable>
        </View>
      </Group>
      <Group title="Simplify debts">
        <View style={styles.row}>
          <ThemedText type="footnote" themeColor="textSecondary" style={styles.flex}>
            Fewest transfers: if A owes B and B owes C, A pays C directly.
          </ThemedText>
          <ToggleSwitch
            value={simplify}
            onValueChange={setSimplify}
            label="Simplify debts"
            testID="split-group-settings-simplify"
          />
        </View>
      </Group>
      <Group title="Default split">
        <Chips
          options={defaultOptions}
          value={defaultChoice}
          onChange={setDefaultChoice}
          idPrefix="split-group-settings-default"
        />
        {defaultChoice !== 'none'
          ? members.map((m) => (
              <View key={m} style={styles.row}>
                <ThemedText style={styles.name} numberOfLines={1}>
                  {label(m)}
                </ThemedText>
                <View style={styles.flex}>
                  <Field
                    label={`${label(m)} default ${defaultChoice}`}
                    value={defaultInputs[m] ?? ''}
                    onChangeText={(t) => setDefaultInputs({ ...defaultInputs, [m]: t })}
                    placeholder="0"
                    keyboardType="decimal-pad"
                    testID={`split-group-settings-default-${m}`}
                  />
                </View>
                <ThemedText themeColor="textTertiary">
                  {defaultChoice === 'percent' ? '%' : 'shares'}
                </ThemedText>
              </View>
            ))
          : null}
      </Group>
      {error ? (
        <ThemedText themeColor="danger" role="alert" testID="split-group-settings-error">
          {error}
        </ThemedText>
      ) : null}
      {group ? (
        <View style={styles.danger}>
          <Pressable
            role="button"
            aria-label={group.archivedAt ? 'Unarchive group' : 'Archive group'}
            onPress={() =>
              archive.mutate(
                { id: group.id, archived: !group.archivedAt },
                { onSuccess: () => goBack() },
              )
            }
            style={styles.tap}
            testID="split-group-settings-archive">
            <ThemedText themeColor="accentText">
              {group.archivedAt ? 'Unarchive group' : 'Archive group'}
            </ThemedText>
          </Pressable>
          <Pressable
            role="button"
            aria-label="Delete group"
            onPress={confirmDelete}
            style={styles.tap}
            testID="split-group-settings-delete">
            <ThemedText themeColor="danger">Delete group</ThemedText>
          </Pressable>
        </View>
      ) : null}
    </SplitScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: Layout.minTouchAndroid,
  },
  name: { width: 96 },
  tap: {
    minWidth: Layout.minTouchAndroid,
    minHeight: Layout.minTouchAndroid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  danger: { alignItems: 'center', gap: Spacing.one },
});
