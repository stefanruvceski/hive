import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { SaveButton } from '@/components/ui/save-button';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { Layout, Spacing } from '@/constants/theme';
import { useToday } from '@/hooks/use-today';
import { formatExact, minorToText, parseAmount } from '@/utils/amount';

import {
  type Expense,
  type Group as SplitGroupRow,
  type Person,
  useDeleteExpense,
  useSaveExpense,
  useSplitState,
} from '../../data/queries';
import { type SplitMethod, splitMethods } from '../../data/schema';
import { isIsoDate } from '../../domain/dates';
import {
  inputsToValues,
  parseDefault,
  parseSigned,
  payersFrom,
  valuesToInputs,
} from '../../domain/expense-form';
import { categories } from '../../domain/overview';
import { type ExpenseItem, problem, shares } from '../../domain/splits';
import { DateField } from '../components/date-field';
import { Chips, Field, Group, MultiChips } from '../components/fields';
import { Gate } from '../components/gate';
import { SplitScreen } from '../components/split-screen';

const methodLabels: Record<SplitMethod, string> = {
  equal: 'Equally',
  exact: 'Exact amounts',
  percent: 'Percent',
  shares: 'Shares',
  adjust: 'Adjust ±',
  items: 'By item',
};

const methodHints: Record<SplitMethod, string> = {
  equal: 'Everyone ticked pays the same.',
  exact: 'Type what each person owes; it must add up to the total.',
  percent: 'Percentages must add up to 100.',
  shares: 'E.g. 2 for a couple and 1 for a single person.',
  adjust: 'Split equally, then add or take off an amount per person.',
  items: 'Who had what; tax, tip or service left over is shared in proportion.',
};

/** Add or edit an expense: who paid, how it is split, with a live "who owes what". */
export function SplitExpense({ groupId, id }: { groupId?: string; id?: string }) {
  const state = useSplitState();
  const title = id ? 'Edit expense' : 'New expense';
  const data = state.data;
  if (!data) {
    return (
      <SplitScreen id="split-expense" title={title}>
        <Gate queries={[state]} id="split-expense">
          {null}
        </Gate>
      </SplitScreen>
    );
  }
  const expense = id ? data.expenses.find((e) => e.id === id) : undefined;
  const live = data.groups.filter((g) => !g.archivedAt || g.id === expense?.groupId);
  const start = live.find((g) => g.id === (expense?.groupId ?? groupId)) ?? live[0];
  if (!start || !data.me) {
    return (
      <SplitScreen id="split-expense" title={title}>
        <ThemedText themeColor="textSecondary" testID="split-expense-no-group">
          Add someone to share with first.
        </ThemedText>
      </SplitScreen>
    );
  }
  return (
    <ExpenseForm
      key={expense?.id ?? 'new'}
      title={title}
      groups={live}
      start={start}
      expense={expense}
      people={data.people}
      me={data.me.id}
    />
  );
}

function ExpenseForm({
  title,
  groups,
  start,
  expense,
  people,
  me,
}: {
  title: string;
  groups: SplitGroupRow[];
  start: SplitGroupRow;
  expense?: Expense;
  people: Person[];
  me: string;
}) {
  const today = useToday();
  const save = useSaveExpense();
  const remove = useDeleteExpense();
  const startDefault = expense ? null : parseDefault(start.defaultValues, start.members);
  const startMethod: SplitMethod =
    expense?.method ?? (startDefault && start.defaultMethod ? start.defaultMethod : 'equal');
  const startValues = expense?.values ?? startDefault ?? {};

  const [groupId, setGroupId] = useState(start.id);
  const group = groups.find((g) => g.id === groupId) ?? start;
  const members = group.members;
  const [what, setWhat] = useState(expense?.title ?? '');
  const [amountText, setAmountText] = useState(expense ? minorToText(expense.amountMinor) : '');
  const [date, setDate] = useState(expense?.date ?? today);
  const [category, setCategory] = useState(expense?.category ?? 'General');
  const [note, setNote] = useState(expense?.note ?? '');
  const startPayers = Object.keys(expense?.paidBy ?? {});
  const [payer, setPayer] = useState<string>(
    startPayers.length === 1 ? (startPayers[0] ?? me) : me,
  );
  const [several, setSeveral] = useState<Record<string, string> | null>(
    startPayers.length > 1 ? valuesToInputs('exact', expense?.paidBy ?? {}) : null,
  );
  const [method, setMethod] = useState<SplitMethod>(startMethod);
  const [checked, setChecked] = useState<Set<string>>(
    new Set(
      startMethod === 'equal' && Object.keys(startValues).length > 0
        ? Object.keys(startValues).filter((k) => (startValues[k] ?? 0) > 0)
        : members,
    ),
  );
  const [inputs, setInputs] = useState<Record<string, string>>(
    startMethod === 'equal' ? {} : valuesToInputs(startMethod, startValues),
  );
  const [items, setItems] = useState<{ name: string; amount: string; people: string[] }[]>(
    expense?.items.map((i) => ({ ...i, amount: minorToText(i.amount), people: [...i.people] })) ??
      [],
  );
  const [error, setError] = useState<string | null>(null);

  const name = (pid: string) =>
    pid === me ? 'You' : (people.find((p) => p.id === pid)?.name ?? '?');
  const options = members.map((m) => ({ value: m, label: name(m) }));

  const build = (): { draft: Parameters<typeof save.mutate>[0] } | { error: string } => {
    const amount = parseAmount(amountText);
    if (amount === null) return { error: 'Enter an amount greater than zero.' };
    if (!isIsoDate(date)) return { error: 'Pick a date.' };
    const paidBy = payersFrom(amount, payer, several);
    if (paidBy === null) return { error: 'Check who paid how much.' };
    const parsedItems: ExpenseItem[] = [];
    for (const item of items) {
      const v = parseSigned(item.amount);
      if (v === null) return { error: 'Check the item amounts.' };
      parsedItems.push({ name: item.name || 'Item', amount: v, people: item.people });
    }
    const values = inputsToValues(method, members, checked, inputs);
    if ('error' in values) return values;
    const draft = {
      id: expense?.id ?? null,
      groupId: group.id,
      title: what,
      amount,
      currency: group.currency,
      rate: 1,
      date,
      category,
      method,
      paidBy,
      values: values.values,
      items: method === 'items' ? parsedItems : [],
      note,
    };
    const why = problem(draft, members);
    return why ? { error: why } : { draft };
  };

  const built = build();
  const preview = 'draft' in built ? shares(built.draft, members) : null;

  const submit = () => {
    if ('error' in built) return setError(built.error);
    setError(null);
    save.mutate(built.draft, {
      onSuccess: () => router.back(),
      onError: (e) => setError(e instanceof Error ? e.message : 'Could not save.'),
    });
  };

  const confirmDelete = () => {
    if (!expense) return;
    Alert.alert('Delete this expense?', 'Balances will no longer include it.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => remove.mutate(expense.id, { onSuccess: () => router.back() }),
      },
    ]);
  };

  const setInput = (pid: string, text: string) => setInputs((old) => ({ ...old, [pid]: text }));
  const unit = method === 'percent' ? '%' : method === 'shares' ? 'shares' : group.currency;

  return (
    <SplitScreen
      id="split-expense"
      title={title}
      trailing={
        <SaveButton onPress={submit} disabled={save.isPending} testID="split-expense-save" />
      }>
      {groups.length > 1 && !expense ? (
        <Group title="Group">
          <Chips
            options={groups.map((g) => ({ value: g.id, label: g.name }))}
            value={groupId}
            onChange={(next) => {
              setGroupId(next);
              const g = groups.find((x) => x.id === next);
              if (g) {
                setChecked(new Set(g.members));
                setPayer(me);
                setSeveral(null);
              }
            }}
            idPrefix="split-expense-group"
          />
        </Group>
      ) : null}
      <Group title="What and how much">
        <Field
          label="Description"
          value={what}
          onChangeText={setWhat}
          placeholder="Dinner, rent, tickets…"
          autoCapitalize="sentences"
          testID="split-expense-what"
        />
        <View style={styles.amountRow}>
          <View style={styles.flex}>
            <Field
              label="Amount"
              value={amountText}
              onChangeText={setAmountText}
              placeholder="0.00"
              keyboardType="decimal-pad"
              testID="split-expense-amount"
            />
          </View>
          <ThemedText themeColor="textTertiary">{group.currency}</ThemedText>
        </View>
        <DateField label="Date" value={date} onChange={setDate} testID="split-expense-date" />
      </Group>
      <Group title="Category">
        <Chips
          options={categories.map((c) => ({ value: c.name, label: `${c.emoji} ${c.name}` }))}
          value={category}
          onChange={setCategory}
          idPrefix="split-expense-category"
        />
      </Group>
      <Group title="Paid by">
        {several === null ? (
          <Chips
            options={options}
            value={payer}
            onChange={setPayer}
            idPrefix="split-expense-payer"
          />
        ) : (
          members.map((m) => (
            <PersonInput
              key={m}
              name={name(m)}
              value={several[m] ?? ''}
              onChange={(t) => setSeveral({ ...several, [m]: t })}
              unit={group.currency}
              testID={`split-expense-paid-${m}`}
            />
          ))
        )}
        <View style={styles.switchRow}>
          <ThemedText style={styles.flex}>Several people paid</ThemedText>
          <ToggleSwitch
            value={several !== null}
            onValueChange={(on) => setSeveral(on ? {} : null)}
            label="Several people paid"
            testID="split-expense-several"
          />
        </View>
      </Group>
      <Group title="Split">
        <Chips
          options={splitMethods.map((m) => ({ value: m, label: methodLabels[m] }))}
          value={method}
          onChange={setMethod}
          idPrefix="split-expense-method"
        />
        <ThemedText type="footnote" themeColor="textTertiary" testID="split-expense-method-hint">
          {methodHints[method]}
        </ThemedText>
        {method === 'equal' ? (
          <MultiChips
            options={options}
            value={[...checked]}
            onToggle={(pid) => {
              const next = new Set(checked);
              if (next.has(pid)) next.delete(pid);
              else next.add(pid);
              setChecked(next);
            }}
            idPrefix="split-expense-share"
          />
        ) : method === 'items' ? (
          <ItemsEditor
            items={items}
            onChange={setItems}
            options={options}
            currency={group.currency}
          />
        ) : (
          members.map((m) => (
            <PersonInput
              key={m}
              name={name(m)}
              value={inputs[m] ?? ''}
              onChange={(t) => setInput(m, t)}
              unit={unit}
              testID={`split-expense-value-${m}`}
            />
          ))
        )}
      </Group>
      {preview ? (
        <Group title="Who owes what">
          {members.map((m) => (
            <View key={m} style={styles.previewRow}>
              <ThemedText style={styles.flex}>{name(m)}</ThemedText>
              <ThemedText testID={`split-expense-preview-${m}`}>
                {formatExact(preview[m] ?? 0, group.currency)}
              </ThemedText>
            </View>
          ))}
        </Group>
      ) : null}
      <Group title="Note">
        <Field
          label="Note"
          value={note}
          onChangeText={setNote}
          placeholder="Optional"
          testID="split-expense-note"
        />
      </Group>
      {error ? (
        <ThemedText themeColor="danger" role="alert" testID="split-expense-error">
          {error}
        </ThemedText>
      ) : null}
      {expense ? (
        <Pressable
          role="button"
          aria-label="Delete expense"
          onPress={confirmDelete}
          testID="split-expense-delete"
          style={styles.delete}>
          <ThemedText themeColor="danger">Delete expense</ThemedText>
        </Pressable>
      ) : null}
    </SplitScreen>
  );
}

function PersonInput({
  name,
  value,
  onChange,
  unit,
  testID,
}: {
  name: string;
  value: string;
  onChange: (text: string) => void;
  unit: string;
  testID: string;
}) {
  return (
    <View style={styles.amountRow}>
      <ThemedText style={styles.name} numberOfLines={1}>
        {name}
      </ThemedText>
      <View style={styles.flex}>
        <Field
          label={`${name}, ${unit}`}
          value={value}
          onChangeText={onChange}
          placeholder="0"
          keyboardType="numbers-and-punctuation"
          testID={testID}
        />
      </View>
      <ThemedText themeColor="textTertiary">{unit}</ThemedText>
    </View>
  );
}

type ItemDraft = { name: string; amount: string; people: string[] };

function ItemsEditor({
  items,
  onChange,
  options,
  currency,
}: {
  items: ItemDraft[];
  onChange: (items: ItemDraft[]) => void;
  options: { value: string; label: string }[];
  currency: string;
}) {
  const update = (i: number, patch: Partial<ItemDraft>) =>
    onChange(items.map((item, j) => (j === i ? { ...item, ...patch } : item)));
  return (
    <View style={styles.items}>
      {items.map((item, i) => (
        <View key={i} style={styles.item} testID={`split-item-${i}`}>
          <View style={styles.amountRow}>
            <View style={styles.flex}>
              <Field
                label={`Item ${i + 1} name`}
                value={item.name}
                onChangeText={(name) => update(i, { name })}
                placeholder="Item"
                testID={`split-item-${i}-name`}
              />
            </View>
            <View style={styles.itemAmount}>
              <Field
                label={`Item ${i + 1} amount`}
                value={item.amount}
                onChangeText={(amount) => update(i, { amount })}
                placeholder="0.00"
                keyboardType="decimal-pad"
                testID={`split-item-${i}-amount`}
              />
            </View>
            <ThemedText themeColor="textTertiary">{currency}</ThemedText>
            <Pressable
              role="button"
              aria-label={`Remove item ${i + 1}`}
              onPress={() => onChange(items.filter((_, j) => j !== i))}
              testID={`split-item-${i}-remove`}
              style={styles.remove}>
              <ThemedText themeColor="danger">✕</ThemedText>
            </Pressable>
          </View>
          <MultiChips
            options={options}
            value={item.people}
            onToggle={(pid) =>
              update(i, {
                people: item.people.includes(pid)
                  ? item.people.filter((p) => p !== pid)
                  : [...item.people, pid],
              })
            }
            idPrefix={`split-item-${i}-person`}
          />
        </View>
      ))}
      <Pressable
        role="button"
        aria-label="Add item"
        onPress={() =>
          onChange([...items, { name: '', amount: '', people: options.map((o) => o.value) }])
        }
        testID="split-item-add"
        style={styles.addItem}>
        <ThemedText themeColor="accentText">+ Add item</ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  name: { width: 96 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: Layout.minTouchAndroid,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: Layout.minTouch,
  },
  items: { gap: Spacing.three },
  item: { gap: Spacing.one },
  itemAmount: { width: 96 },
  remove: {
    minWidth: Layout.minTouchAndroid,
    minHeight: Layout.minTouchAndroid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addItem: { minHeight: Layout.minTouchAndroid, justifyContent: 'center' },
  delete: {
    minHeight: Layout.minTouchAndroid,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
