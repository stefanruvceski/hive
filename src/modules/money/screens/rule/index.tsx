import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { SaveButton } from '@/components/ui/save-button';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { useConfirmDiscard } from '@/hooks/use-confirm-discard';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { useToday } from '@/hooks/use-today';
import { baseCurrency, currencies, minorToText, parseAmount } from '@/utils/amount';
import { goBack } from '@/utils/navigation';

import { type Category, useCategories } from '../../data/queries';
import { type Rule, useRecurring, useSaveRule } from '../../data/recurring-queries';
import type { CategoryKind, Frequency } from '../../data/schema';
import { isIsoDate } from '../../domain/dates';
import { type Business, ownerForView, ownerOf, spaceOfOwner } from '../../domain/owners';
import { weekdayName } from '../../domain/recurring';
import { DateField } from '../components/date-field';
import { Chips, Field, Group } from '../components/fields';
import { Gate } from '../components/gate';
import { MoneyScreen } from '../components/money-screen';
import { useMoneyView } from '../components/use-money-view';

const kindOptions = [
  { value: 'expense', label: 'Expense' },
  { value: 'income', label: 'Income' },
] as const;
/** 1 (Monday) to 7 (Sunday) for a `YYYY-MM-DD` day. */
function isoWeekday(iso: string): number {
  const [year = 0, month = 1, date = 1] = iso.split('-').map(Number);
  return ((new Date(year, month - 1, date).getDay() + 6) % 7) + 1;
}

const frequencyOptions = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'weekly', label: 'Weekly' },
] as const;

/** Add or edit a recurring rule. Editing changes what comes next; entries already made stay. */
export function MoneyRule({ id }: { id?: string }) {
  const rules = useRecurring();
  const categories = useCategories();
  const scope = useMoneyView();
  const rule = id ? rules.data?.find((row) => row.id === id) : undefined;
  const queries = [rules, categories, ...scope.queries];
  const title = id ? 'Edit rule' : 'New rule';
  if (queries.some((query) => query.data === undefined)) {
    return (
      <MoneyScreen id="money-rule" title={title}>
        <Gate queries={queries} id="money-rule">
          {null}
        </Gate>
      </MoneyScreen>
    );
  }
  if (id && !rule) {
    return (
      <MoneyScreen id="money-rule" title={title}>
        <ThemedText role="alert" testID="money-rule-missing">
          This rule no longer exists.
        </ThemedText>
      </MoneyScreen>
    );
  }
  // Keyed by id: opening another rule on the same screen starts a fresh form.
  return (
    <RuleForm
      key={id ?? 'new'}
      title={title}
      rule={rule}
      categories={categories.data ?? []}
      businesses={scope.live}
      startOwner={rule ? ownerOf(rule) : ownerForView(scope.view)}
    />
  );
}

function RuleForm({
  title,
  rule,
  categories,
  businesses,
  startOwner,
}: {
  title: string;
  rule?: Rule;
  categories: Category[];
  businesses: Business[];
  startOwner: string;
}) {
  const today = useToday();
  const save = useSaveRule();
  const guard = useSubmitGuard();
  const [kind, setKind] = useState<CategoryKind>(rule?.kind ?? 'expense');
  const [amount, setAmount] = useState(rule ? minorToText(rule.amountMinor) : '');
  const [currency, setCurrency] = useState(rule?.currency ?? baseCurrency);
  const [categoryId, setCategoryId] = useState<string | null>(rule?.categoryId ?? null);
  const [note, setNote] = useState(rule?.note ?? '');
  const [frequency, setFrequency] = useState<Frequency>(rule?.frequency ?? 'monthly');
  const [day, setDay] = useState(String(rule?.day ?? Number(today.slice(8))));
  const [start, setStart] = useState(rule?.startDate ?? today);
  const [owner, setOwner] = useState(startOwner);
  const space = spaceOfOwner(owner);
  const [error, setError] = useState<string | null>(null);
  const leave = useConfirmDiscard({
    kind,
    amount,
    currency,
    categoryId,
    note,
    frequency,
    day,
    start,
    owner,
  });

  // An archived category the rule already uses stays choosable while editing it.
  const choices = categories.filter(
    (c) => c.space === space && c.kind === kind && (!c.archivedAt || c.id === rule?.categoryId),
  );

  const changeFrequency = (next: Frequency) => {
    setFrequency(next);
    const current = Number(day);
    if (next === 'weekly' && !(Number.isInteger(current) && current >= 1 && current <= 7))
      setDay(String(isoWeekday(today)));
  };
  const chosen = choices.some((c) => c.id === categoryId) ? categoryId : null;

  const submit = () => {
    const minor = parseAmount(amount);
    const dayNumber = Number(day);
    const max = frequency === 'weekly' ? 7 : 31;
    if (minor === null) return setError('Enter an amount greater than zero.');
    if (!chosen) return setError('Choose a category.');
    if (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > max)
      return setError(
        frequency === 'weekly'
          ? 'Weekday must be 1 (Monday) to 7 (Sunday).'
          : 'Day must be 1 to 31.',
      );
    if (!isIsoDate(start)) return setError('Enter the start date as YYYY-MM-DD.');
    setError(null);
    guard((release) =>
      save.mutate(
        {
          id: rule?.id,
          space,
          businessId: owner === 'private' ? null : owner,
          kind,
          amountMinor: minor,
          currency,
          categoryId: chosen,
          note,
          frequency,
          day: dayNumber,
          startDate: start,
        },
        {
          onSuccess: () => leave(() => goBack()),
          onError: () => {
            release();
            setError('Could not save. Try again.');
          },
        },
      ),
    );
  };

  return (
    <MoneyScreen
      id="money-rule"
      title={title}
      trailing={<SaveButton onPress={submit} disabled={save.isPending} testID="money-rule-save" />}>
      <SegmentedControl
        options={kindOptions}
        value={kind}
        onChange={setKind}
        label="Rule type"
        testID="money-rule-kind"
      />
      {businesses.length > 0 ? (
        <Group title="Owner">
          <Chips
            options={[
              { value: 'private', label: 'Private' },
              ...businesses.map((b) => ({ value: b.id, label: b.name })),
            ]}
            value={owner}
            onChange={setOwner}
            idPrefix="money-rule-owner"
          />
        </Group>
      ) : null}
      <Group title="Amount">
        <Field
          label="Amount"
          value={amount}
          onChangeText={setAmount}
          placeholder="0.00"
          keyboardType="decimal-pad"
          testID="money-rule-amount"
        />
        <Chips
          options={currencies.map((c) => ({ value: c, label: c }))}
          value={currency}
          onChange={setCurrency}
          idPrefix="money-rule-currency"
        />
      </Group>
      <Group title="Category">
        <Chips
          options={choices.map((c) => ({ value: c.id, label: `${c.emoji} ${c.name}` }))}
          value={chosen}
          onChange={setCategoryId}
          idPrefix="money-rule-category"
        />
      </Group>
      <Group title="Repeats">
        <SegmentedControl
          options={frequencyOptions}
          value={frequency}
          onChange={changeFrequency}
          label="Frequency"
          testID="money-rule-frequency"
        />
        <Field
          label={frequency === 'weekly' ? 'Weekday, 1 to 7' : 'Day of month, 1 to 31'}
          value={day}
          onChangeText={setDay}
          keyboardType="number-pad"
          maxLength={2}
          testID="money-rule-day"
        />
        {frequency === 'weekly' && Number(day) >= 1 && Number(day) <= 7 ? (
          <ThemedText
            type="footnote"
            themeColor="textTertiary">{`Every ${weekdayName(Number(day))}`}</ThemedText>
        ) : null}
        <DateField label="Starts" value={start} onChange={setStart} testID="money-rule-start" />
      </Group>
      <Group title="Note">
        <Field
          label="Note"
          value={note}
          onChangeText={setNote}
          placeholder="Optional"
          testID="money-rule-note"
        />
      </Group>
      {error ? (
        <ThemedText themeColor="danger" role="alert" testID="money-rule-error">
          {error}
        </ThemedText>
      ) : null}
    </MoneyScreen>
  );
}
