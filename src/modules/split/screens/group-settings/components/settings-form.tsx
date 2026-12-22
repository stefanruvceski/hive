import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Chips, Field, Group } from '@/components/ui/form-fields';
import { ModuleScreen } from '@/components/ui/module-screen';
import { SaveButton } from '@/components/ui/save-button';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { Layout, Spacing } from '@/constants/theme';
import { useConfirmDiscard } from '@/hooks/use-confirm-discard';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { baseCurrency, currencies, formatExact } from '@/utils/amount';
import { goBack } from '@/utils/navigation';

import { PeoplePicker } from './people-picker';
import {
  type Group as SplitGroupRow,
  type SplitState,
  useArchiveGroup,
  useDeleteGroup,
  useSaveGroup,
} from '../../../data/queries';
import { type GroupKind, groupKinds } from '../../../data/schema';
import { debts } from '../../../domain/balances';
import { saveErrorText } from '../../../domain/errors';
import {
  type DefaultChoice,
  defaultSplit,
  parseDefault,
  valuesToInputs,
} from '../../../domain/expense-form';
import { ledgerOf } from '../../../domain/overview';
import { namesOf, peopleUsedIn, sameName } from '../../../domain/people';
import { UnitField } from '../../components/unit-field';

const kindLabels: Record<GroupKind, string> = {
  couple: 'Two people',
  trip: 'Trip',
  home: 'Home',
  other: 'Other',
};

const defaultOptions = [
  { value: 'none', label: 'Equally' },
  { value: 'percent', label: 'Percent' },
  { value: 'shares', label: 'Shares' },
] as const;

/** Someone added here who does not exist yet, with their part of the default split. */
type NewPerson = { name: string; part: string };

/** The group form; `group` is undefined for a new one. */
export function SettingsForm({
  title,
  group,
  data,
}: {
  title: string;
  group?: SplitGroupRow;
  data: SplitState;
}) {
  const save = useSaveGroup();
  const archive = useArchiveGroup();
  const remove = useDeleteGroup();
  const guard = useSubmitGuard();
  const me = data.me?.id;
  const label = namesOf(data.people);
  const others = data.people.filter((p) => !p.isMe);
  // Anyone an expense or payment of this group names stays in it: removing them would orphan
  // what they paid, owe or received.
  const locked = group ? peopleUsedIn(group, data) : new Set<string>();
  const hasRows =
    group !== undefined &&
    (data.expenses.some((e) => e.groupId === group.id) ||
      data.payments.some((p) => p.groupId === group.id));

  const [name, setName] = useState(group?.name ?? '');
  const [kind, setKind] = useState<GroupKind>(group?.kind ?? 'trip');
  const [currency, setCurrency] = useState<string>(group?.currency ?? baseCurrency);
  const [memberIds, setMemberIds] = useState<string[]>(
    (group?.members ?? []).filter((m) => m !== me),
  );
  const [newName, setNewName] = useState('');
  const [newPeople, setNewPeople] = useState<NewPerson[]>([]);
  const [nameNote, setNameNote] = useState<string | null>(null);
  const [simplify, setSimplify] = useState(group?.simplify ?? true);
  const startDefault = group ? parseDefault(group.defaultValues, group.members) : null;
  const [choice, setChoice] = useState<DefaultChoice>(
    startDefault && (group?.defaultMethod === 'percent' || group?.defaultMethod === 'shares')
      ? group.defaultMethod
      : 'none',
  );
  const [parts, setParts] = useState<Record<string, string>>(
    startDefault && group?.defaultMethod ? valuesToInputs(group.defaultMethod, startDefault) : {},
  );
  const [error, setError] = useState<string | null>(null);
  const leave = useConfirmDiscard({
    name,
    kind,
    currency,
    memberIds,
    newName,
    newPeople,
    simplify,
    choice,
    parts,
  });

  const members = [...(me ? [me] : []), ...memberIds];

  /** The people with whoever is still typed in the "Add a person" field, matched to known names. */
  const withTyped = () => {
    const typed = newName.trim();
    const same = typed ? sameName(others, typed) : undefined;
    if (!typed) return { memberIds, newPeople, note: null };
    if (same) {
      return memberIds.includes(same.id)
        ? { memberIds, newPeople, note: `${same.name} is already in the group.` }
        : { memberIds: [...memberIds, same.id], newPeople, note: null };
    }
    const twice = sameName(
      newPeople.map((p) => ({ id: p.name, name: p.name, isMe: false })),
      typed,
    );
    return twice
      ? { memberIds, newPeople, note: `${twice.name} is already added.` }
      : { memberIds, newPeople: [...newPeople, { name: typed, part: '' }], note: null };
  };

  const addTyped = () => {
    const next = withTyped();
    setMemberIds(next.memberIds);
    setNewPeople(next.newPeople);
    setNameNote(next.note);
    setNewName('');
  };

  const submit = () => {
    const people = withTyped();
    // Shown in the lists from here on, so a part can be typed for them if one is missing.
    addTyped();
    const defaults = defaultSplit(choice, [
      ...[...(me ? [me] : []), ...people.memberIds].map((id) => ({
        name: label(id),
        text: parts[id] ?? '',
      })),
      ...people.newPeople.map((p) => ({ name: p.name, text: p.part })),
    ]);
    if ('error' in defaults) return setError(defaults.error);
    setError(null);
    const ids = [...(me ? [me] : []), ...people.memberIds];
    const known = defaults.values?.slice(0, ids.length);
    guard((release) =>
      save.mutate(
        {
          id: group?.id ?? null,
          name,
          kind,
          currency,
          simplify,
          memberIds: people.memberIds,
          newNames: people.newPeople.map((p) => p.name),
          defaultMethod: choice === 'none' ? null : choice,
          defaultValues: known ? Object.fromEntries(ids.map((id, i) => [id, known[i] ?? 0])) : null,
          newDefaults: defaults.values?.slice(ids.length),
        },
        {
          onSuccess: (savedId) =>
            leave(() =>
              group
                ? goBack()
                : router.replace({ pathname: '/split/group', params: { id: savedId } }),
            ),
          onError: (e) => {
            release();
            setError(saveErrorText(e));
          },
        },
      ),
    );
  };

  const setArchived = (target: SplitGroupRow, archived: boolean) =>
    guard((release) =>
      archive.mutate(
        { id: target.id, archived },
        {
          onSuccess: () => {
            leave(() => goBack());
            showSnackbar({
              message: archived ? `${target.name} archived` : `${target.name} is back in use`,
            });
          },
          onError: () => {
            release();
            setError(
              archived ? 'Could not archive. Try again.' : 'Could not unarchive. Try again.',
            );
          },
        },
      ),
    );

  const archiveOrBack = (target: SplitGroupRow) => {
    if (target.archivedAt) return setArchived(target, false);
    const open = debts(ledgerOf(target, data.expenses, data.payments));
    if (open.length === 0) return setArchived(target, true);
    const lines = open.map(
      (d) => `${label(d.fromId)} → ${label(d.toId)}: ${formatExact(d.amount, target.currency)}`,
    );
    Alert.alert(
      `Archive ${target.name}?`,
      `Not everything is settled:\n${lines.join('\n')}\n\nAn archived group is left out of your totals.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Archive', onPress: () => setArchived(target, true) },
      ],
    );
  };

  const confirmDelete = (target: SplitGroupRow) =>
    Alert.alert(
      `Delete ${target.name}?`,
      'Its expenses and payments are deleted too. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () =>
            guard((release) =>
              remove.mutate(target.id, {
                onSuccess: () => leave(() => router.dismissTo('/split')),
                onError: () => {
                  release();
                  setError('Could not delete. Nothing was removed; try again.');
                },
              }),
            ),
        },
      ],
    );

  const unit = choice === 'percent' ? '%' : 'shares';

  return (
    <ModuleScreen
      id="split-group-settings"
      title={title}
      error={error}
      trailing={
        <SaveButton onPress={submit} disabled={save.isPending} testID="split-group-settings-save" />
      }>
      <Group>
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
          label="Kind"
          options={groupKinds.map((k) => ({ value: k, label: kindLabels[k] }))}
          value={kind}
          onChange={setKind}
          idPrefix="split-group-settings-kind"
        />
      </Group>
      <Group title="Currency">
        {hasRows ? (
          <ThemedText themeColor="textSecondary" testID="split-group-settings-currency-locked">
            {`${currency} — fixed once the group has expenses or payments.`}
          </ThemedText>
        ) : (
          <Chips
            label="Currency"
            options={currencies.map((c) => ({ value: c, label: c }))}
            value={currency}
            onChange={setCurrency}
            idPrefix="split-group-settings-currency"
          />
        )}
      </Group>
      <PeoplePicker
        people={others.map((p) => ({
          value: p.id,
          label: p.name,
          disabled: locked.has(p.id) && memberIds.includes(p.id),
        }))}
        memberIds={memberIds}
        onToggle={(id) =>
          setMemberIds(
            memberIds.includes(id) ? memberIds.filter((m) => m !== id) : [...memberIds, id],
          )
        }
        added={newPeople.map((p) => p.name)}
        onRemoveAdded={(i) => setNewPeople(newPeople.filter((_, j) => j !== i))}
        typed={newName}
        onTyped={(text) => {
          setNewName(text);
          setNameNote(null);
        }}
        onAdd={addTyped}
        note={nameNote}
      />
      <Group title="Simplify debts">
        <View style={styles.row}>
          <ThemedText type="footnote" themeColor="textSecondary" style={styles.flex}>
            As few transfers as possible: if A owes B and B owes C, A pays C directly.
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
          label="Default split"
          options={defaultOptions}
          value={choice}
          onChange={setChoice}
          idPrefix="split-group-settings-default"
        />
        {choice !== 'none' ? (
          <>
            {members.map((m) => (
              <UnitField
                key={m}
                label={label(m)}
                value={parts[m] ?? ''}
                onChangeText={(text) => setParts({ ...parts, [m]: text })}
                placeholder="0"
                unit={unit}
                testID={`split-group-settings-default-${m}`}
              />
            ))}
            {newPeople.map((p, i) => (
              <UnitField
                key={p.name}
                label={`${p.name} (new)`}
                value={p.part}
                onChangeText={(part) =>
                  setNewPeople(newPeople.map((x, j) => (j === i ? { ...x, part } : x)))
                }
                placeholder="0"
                unit={unit}
                testID={`split-group-settings-default-new-${i}`}
              />
            ))}
          </>
        ) : null}
      </Group>
      {group ? (
        <View>
          <TextButton
            label={group.archivedAt ? 'Unarchive group' : 'Archive group'}
            onPress={() => archiveOrBack(group)}
            testID="split-group-settings-archive"
          />
          <TextButton
            label="Delete group"
            destructive
            onPress={() => confirmDelete(group)}
            testID="split-group-settings-delete"
          />
        </View>
      ) : null}
    </ModuleScreen>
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
});
