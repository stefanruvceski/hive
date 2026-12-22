import { router } from 'expo-router';
import { type ComponentRef, useRef, useState } from 'react';
import { Alert, type TextInput } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Chips, Field, Group } from '@/components/ui/form-fields';
import { ModuleScreen } from '@/components/ui/module-screen';
import { SaveButton } from '@/components/ui/save-button';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';
import { useConfirmDiscard } from '@/hooks/use-confirm-discard';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { useToday } from '@/hooks/use-today';
import {
  amountError,
  formatExact,
  minorToField,
  numberToField,
  parseAmount,
  parseRate,
} from '@/utils/amount';
import { type ExpenseHandoff, handOver } from '@/utils/expense-draft';
import { goBack } from '@/utils/navigation';

import { AmountGroup } from './amount-group';
import type { ItemDraft } from './items-editor';
import { PaidBy } from './paid-by';
import { Preview } from './preview';
import { RepeatGroup } from './repeat-group';
import { SplitEditor } from './split-editor';
import {
  type Expense,
  type ExpenseDraft,
  type Group as SplitGroupRow,
  type SplitState,
  useDeleteExpense,
  useRestoreExpense,
  useSaveExpense,
} from '../../../data/queries';
import type { Repeat, SplitMethod } from '../../../data/schema';
import { isIsoDate } from '../../../domain/dates';
import { saveErrorText } from '../../../domain/errors';
import {
  categoryFor,
  inputsToValues,
  itemsTotal,
  lastRate,
  parseSigned,
  payersFrom,
  startSplit,
  valuesToInputs,
  withoutDefault,
} from '../../../domain/expense-form';
import { categories } from '../../../domain/overview';
import { namesOf } from '../../../domain/people';
import { type ExpenseItem, peopleOn, problem, shares } from '../../../domain/splits';

type Built = { draft: ExpenseDraft } | { error: string };

/** The expense form; `start` is the group it opens in. */
export function ExpenseForm({
  title,
  data,
  groups,
  start,
  expense,
  draft: given,
  me,
}: {
  title: string;
  data: SplitState;
  groups: SplitGroupRow[];
  start: SplitGroupRow;
  expense?: Expense;
  /** What a new expense starts from. */
  draft?: ExpenseHandoff;
  me: string;
}) {
  const today = useToday();
  const save = useSaveExpense();
  const remove = useDeleteExpense();
  const restore = useRestoreExpense();
  const guard = useSubmitGuard();
  const amountInput = useRef<ComponentRef<typeof TextInput>>(null);
  const byItem = given !== undefined && given.items.length > 0;
  const started = byItem
    ? { method: 'items' as const, checked: [...start.members], inputs: {} }
    : startSplit(start, expense);

  const [groupId, setGroupId] = useState(start.id);
  const [what, setWhat] = useState(expense?.title ?? given?.title ?? '');
  const startAmount = expense?.amountMinor ?? given?.amountMinor;
  const [amountText, setAmountText] = useState(
    startAmount === undefined ? '' : minorToField(startAmount),
  );
  const [currency, setCurrency] = useState<string>(
    expense?.currency ?? given?.currency ?? start.currency,
  );
  const rateFor = (from: string, to: string): string => {
    const known = from === to ? null : lastRate(data.expenses, data.groups, from, to);
    return known === null ? '' : numberToField(known);
  };
  const [rateText, setRateText] = useState(
    expense ? numberToField(expense.rate) : given ? rateFor(given.currency, start.currency) : '',
  );
  const [date, setDate] = useState(expense?.date ?? given?.date ?? today);
  const [picked, setPicked] = useState(expense?.category ?? null);
  // Until one is picked: what the last expense with this name was filed under.
  const category = picked ?? categoryFor(data.expenses, what) ?? 'General';
  const [note, setNote] = useState(expense?.note ?? '');
  const startPayers = Object.keys(expense?.paidBy ?? {});
  const [payer, setPayer] = useState(startPayers.length === 1 ? (startPayers[0] ?? me) : me);
  const [several, setSeveral] = useState<Record<string, string> | null>(
    startPayers.length > 1 ? valuesToInputs('exact', expense?.paidBy ?? {}) : null,
  );
  const [method, setMethod] = useState<SplitMethod>(started.method);
  const [checked, setChecked] = useState<string[]>(started.checked);
  // Kept per method: "60" typed as a percentage is not 60 euros once "Exact amounts" is chosen.
  const [inputs, setInputs] = useState<Partial<Record<SplitMethod, Record<string, string>>>>({
    [started.method]: started.inputs,
  });
  const [items, setItems] = useState<ItemDraft[]>(
    expense?.items.map((i) => ({
      name: i.name,
      amount: minorToField(i.amount),
      people: [...i.people],
    })) ??
      given?.items.map((i) => ({
        name: i.name,
        amount: minorToField(i.amountMinor),
        people: [...start.members],
      })) ??
      [],
  );
  const [repeat, setRepeat] = useState<Repeat | null>(expense?.repeat ?? null);
  const [error, setError] = useState<string | null>(null);
  const leave = useConfirmDiscard({
    groupId,
    what,
    amountText,
    currency,
    rateText,
    date,
    picked,
    note,
    payer,
    several,
    method,
    checked,
    inputs,
    items,
    repeat,
  });

  const group = groups.find((g) => g.id === groupId) ?? start;
  const nameOf = namesOf(data.people);
  // Someone an old expense names who is not in the group: shown, so they can be taken off it.
  const outsiders = expense ? peopleOn(expense).filter((id) => !group.members.includes(id)) : [];
  const everyone = [...group.members, ...outsiders];
  const name = (id: string) =>
    outsiders.includes(id) ? `${nameOf(id)} (not in this group)` : nameOf(id);
  const options = everyone.map((id) => ({ value: id, label: name(id) }));
  const typed = inputs[method] ?? {};
  const foreign = currency !== group.currency;

  /** The expense as it stands, or why it can't be saved yet. */
  const build = (titled: string): Built => {
    const amount = parseAmount(amountText);
    if (amount === null) return { error: amountError(amountText) };
    const rate = foreign ? parseRate(rateText) : 1;
    if (rate === null) return { error: `Enter how much 1 ${currency} is in ${group.currency}.` };
    if (!isIsoDate(date)) return { error: 'Pick a date.' };
    const paidBy = payersFrom(amount, payer, several);
    if (paidBy === null) return { error: 'Check who paid how much.' };
    const parsedItems: ExpenseItem[] = [];
    for (const item of method === 'items' ? items : []) {
      const v = parseSigned(item.amount);
      if (v === null) return { error: 'Check the item amounts.' };
      parsedItems.push({ name: item.name || 'Item', amount: v, people: item.people });
    }
    const sharers = everyone.filter(
      (id) => !outsiders.includes(id) || method === 'equal' || typed[id],
    );
    const values = inputsToValues(method, sharers, new Set(checked), typed);
    if ('error' in values) return values;
    const draft: ExpenseDraft = {
      id: expense?.id ?? null,
      groupId: group.id,
      title: titled,
      amount,
      currency,
      rate,
      date,
      category,
      method,
      paidBy,
      values: values.values,
      items: parsedItems,
      note,
    };
    if (repeat) draft.repeat = repeat;
    else if (expense?.repeat) draft.repeat = null;
    const why = problem(draft, group.members);
    return why ? { error: why } : { draft };
  };

  const chooseGroup = (next: string) => {
    const to = groups.find((g) => g.id === next);
    if (!to || to.id === group.id) return;
    setGroupId(to.id);
    setPayer(me);
    setSeveral(null);
    // Follows the group unless another currency was chosen for this expense.
    if (!foreign) setCurrency(to.currency);
    else setRateText(rateFor(currency, to.currency));
    const fresh = startSplit(to);
    setChecked(fresh.checked);
    // Everyone in the new group shares each item: the old group's people are not in it.
    setItems(items.map((item) => ({ ...item, people: [...to.members] })));
    if (method === 'items' && items.length > 0) {
      setInputs({});
      return;
    }
    setMethod(fresh.method);
    setInputs({ [fresh.method]: fresh.inputs });
  };

  // What this cost the phone's owner, for Money: their share, whoever paid. As saved, not as typed.
  const myShare = expense ? (shares(expense, group.members)[me] ?? 0) : 0;
  const addToMoney = (saved: Expense) => {
    const from = handOver({
      title: saved.title,
      date: saved.date,
      amountMinor: myShare,
      currency: saved.currency,
      items: [],
    });
    router.push({ pathname: '/money/entry', params: { from } });
  };

  const submit = () => {
    const built = build(what);
    if ('error' in built) return setError(built.error);
    setError(null);
    guard((release) =>
      save.mutate(built.draft, {
        onSuccess: () => leave(() => goBack()),
        onError: (e) => {
          release();
          setError(saveErrorText(e));
        },
      }),
    );
  };

  const deleteNow = (gone: Expense) =>
    guard((release) =>
      remove.mutate(gone.id, {
        onSuccess: () => {
          leave(() => goBack());
          showSnackbar({
            message: `Deleted “${gone.title}”`,
            actionLabel: 'Undo',
            // This screen is closed by then, so its own callbacks would no longer run.
            onAction: () =>
              restore
                .mutateAsync(gone)
                .catch(() =>
                  showSnackbar({ message: 'Could not undo the delete.', tone: 'error' }),
                ),
          });
        },
        onError: () => {
          release();
          setError('Could not delete. Nothing was removed; try again.');
        },
      }),
    );

  const confirmDelete = () => {
    if (!expense) return;
    if (!expense.repeat) return deleteNow(expense);
    Alert.alert(
      'Delete this repeating expense?',
      'It stops repeating. Copies already added stay.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deleteNow(expense) },
      ],
    );
  };

  // The preview does not wait for a description.
  const built = build(what.trim() || 'Expense');
  const amount = parseAmount(amountText);
  const missing =
    !expense && method === group.defaultMethod
      ? withoutDefault(group).filter((id) => !typed[id]?.trim())
      : [];
  const template = expense?.repeatOf
    ? data.expenses.find((e) => e.id === expense.repeatOf)
    : undefined;

  return (
    <ModuleScreen
      id="split-expense"
      title={title}
      error={error}
      trailing={
        <SaveButton onPress={submit} disabled={save.isPending} testID="split-expense-save" />
      }>
      <Group title="Group">
        {groups.length > 1 && !expense ? (
          <Chips
            label="Group"
            options={groups.map((g) => ({ value: g.id, label: g.name }))}
            value={group.id}
            onChange={chooseGroup}
            idPrefix="split-expense-group"
          />
        ) : (
          <ThemedText testID="split-expense-group-name">{group.name}</ThemedText>
        )}
      </Group>
      <Group title="What and how much">
        <Field
          label="Description"
          value={what}
          onChangeText={setWhat}
          placeholder="Dinner, rent, tickets…"
          autoCapitalize="sentences"
          autoFocus={!expense && !given}
          returnKeyType="next"
          onSubmitEditing={() => amountInput.current?.focus()}
          testID="split-expense-what"
        />
        <AmountGroup
          amountText={amountText}
          onAmountText={setAmountText}
          amountInput={amountInput}
          currency={currency}
          onCurrency={(next) => {
            setCurrency(next);
            setRateText(rateFor(next, group.currency));
          }}
          rateText={rateText}
          onRateText={setRateText}
          groupCurrency={group.currency}
          itemsSum={method === 'items' ? itemsTotal(items) : 0}
          date={date}
          onDate={setDate}
        />
      </Group>
      <Group title="Category">
        <Chips
          label="Category"
          options={categories.map((c) => ({ value: c.name, label: `${c.emoji} ${c.name}` }))}
          value={category}
          onChange={setPicked}
          idPrefix="split-expense-category"
        />
      </Group>
      <PaidBy
        people={options}
        payer={payer}
        onPayer={setPayer}
        several={several}
        onSeveral={setSeveral}
        amount={amount}
        currency={currency}
      />
      <SplitEditor
        people={options}
        method={method}
        onMethod={setMethod}
        checked={checked}
        onChecked={setChecked}
        inputs={typed}
        onInputs={(next) => setInputs({ ...inputs, [method]: next })}
        items={items}
        onItems={setItems}
        amount={amount}
        currency={currency}
        missing={missing.map(name)}
      />
      {'draft' in built ? (
        <Preview
          draft={built.draft}
          members={group.members}
          name={name}
          groupCurrency={group.currency}
        />
      ) : null}
      {expense?.repeatOf ? (
        template ? (
          <Group title="Repeat">
            <ThemedText themeColor="textSecondary" testID="split-expense-copy">
              Added by a repeating expense. Changes here are for this one only.
            </ThemedText>
            <TextButton
              label="Open the repeating expense"
              align="start"
              onPress={() =>
                router.push({
                  pathname: '/split/expense',
                  params: { groupId: template.groupId, id: template.id },
                })
              }
              testID="split-expense-template"
            />
          </Group>
        ) : null
      ) : (
        <RepeatGroup
          repeat={repeat}
          onChange={setRepeat}
          date={date}
          saved={expense ? { repeat: expense.repeat, through: expense.repeatThrough } : null}
          today={today}
        />
      )}
      <Group>
        <Field
          label="Note"
          value={note}
          onChangeText={setNote}
          placeholder="Optional"
          autoCapitalize="sentences"
          testID="split-expense-note"
        />
      </Group>
      {expense && myShare > 0 ? (
        <TextButton
          label={`Add my share to Money (${formatExact(myShare, expense.currency)})`}
          align="start"
          onPress={() => addToMoney(expense)}
          testID="split-expense-to-money"
        />
      ) : null}
      {expense ? (
        <TextButton
          label="Delete expense"
          destructive
          onPress={confirmDelete}
          testID="split-expense-delete"
        />
      ) : null}
    </ModuleScreen>
  );
}
