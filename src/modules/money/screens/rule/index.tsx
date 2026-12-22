import { useState } from 'react';
import { Alert } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { SaveButton } from '@/components/ui/save-button';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { useConfirmDiscard } from '@/hooks/use-confirm-discard';
import { useFormatDate } from '@/hooks/use-format-date';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { useToday } from '@/hooks/use-today';
import { amountError, baseCurrency, currencies, minorToField, parseAmount } from '@/utils/amount';
import { goBack } from '@/utils/navigation';

import { type Category, useCategories } from '../../data/queries';
import {
  type Rule,
  useCatchUpRecurring,
  useRecurring,
  useSaveRule,
} from '../../data/recurring-queries';
import type { CategoryKind, Frequency } from '../../data/schema';
import { addDays, isIsoDate, isoWeekday } from '../../domain/dates';
import { type Business, ownerForView, ownerOf, spaceOfOwner } from '../../domain/owners';
import {
  describeRule,
  nextOccurrence,
  occurrences,
  usesWeekday,
  weekdayShortNames,
} from '../../domain/recurring';
import { DateField } from '../components/date-field';
import { Chips, Field, FieldLabel, Group } from '../components/fields';
import { Gate } from '../components/gate';
import { MoneyScreen } from '../components/money-screen';
import { useMoneyView } from '../components/use-money-view';

const kindOptions = [
  { value: 'expense', label: 'Expense' },
  { value: 'income', label: 'Income' },
] as const;

const frequencyOptions = [
  { value: 'weekly', label: 'Every week' },
  { value: 'fortnightly', label: 'Every 2 weeks' },
  { value: 'monthly', label: 'Every month' },
  { value: 'quarterly', label: 'Every 3 months' },
  { value: 'yearly', label: 'Every year' },
] as const;

const weekdayOptions = weekdayShortNames.map((label, index) => ({
  value: String(index + 1),
  label,
}));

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
      businesses={scope.businesses.filter((b) => !b.archivedAt || b.id === rule?.businessId)}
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
  const formatDate = useFormatDate();
  const save = useSaveRule();
  const catchUp = useCatchUpRecurring();
  const guard = useSubmitGuard();
  const [kind, setKind] = useState<CategoryKind>(rule?.kind ?? 'expense');
  const [amount, setAmount] = useState(rule ? minorToField(rule.amountMinor) : '');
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

  const weekly = usesWeekday(frequency);
  const changeFrequency = (next: Frequency) => {
    setFrequency(next);
    // 1-7 is a weekday and 1-31 a day of the month: one means nothing as the other.
    if (usesWeekday(next) !== weekly) {
      setDay(String(usesWeekday(next) ? isoWeekday(today) : Number(start.slice(8, 10))));
    }
  };
  const chosen = choices.some((c) => c.id === categoryId) ? categoryId : null;
  const dayNumber = Number(day);
  const dayFits = Number.isInteger(dayNumber) && dayNumber >= 1 && dayNumber <= (weekly ? 7 : 31);
  const schedule =
    dayFits && isIsoDate(start)
      ? { frequency, day: dayNumber, startDate: start, endDate: rule?.endDate ?? null }
      : null;
  const next = schedule ? nextOccurrence(schedule, addDays(today, rule ? 0 : -1)) : null;

  const submit = () => {
    const minor = parseAmount(amount);
    if (minor === null) return setError(amountError(amount));
    if (!chosen) return setError('Choose a category.');
    if (!schedule) return setError('Day must be 1 to 31.');
    setError(null);
    const draft = {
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
    };
    const send = (skipPast?: boolean) =>
      guard((release) =>
        save.mutate(
          { ...draft, skipPast },
          {
            onSuccess: () => {
              // What is due already appears right away, not the next time Money opens.
              catchUp.mutate(today);
              leave(() => goBack());
            },
            onError: () => {
              release();
              setError('Could not save. Try again.');
            },
          },
        ),
      );
    const past = rule ? 0 : occurrences(schedule, start, addDays(today, -1)).length;
    if (past === 0) return send();
    Alert.alert(
      'This rule starts in the past',
      `It was due ${past} ${past === 1 ? 'time' : 'times'} since ${formatDate(start)}. Add ${past === 1 ? 'that entry' : 'those entries'} too?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Only from today', onPress: () => send(true) },
        { text: `Add ${past} ${past === 1 ? 'entry' : 'entries'}`, onPress: () => send() },
      ],
    );
  };

  return (
    <MoneyScreen
      id="money-rule"
      title={title}
      error={error}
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
            label="Owner"
            idPrefix="money-rule-owner"
          />
        </Group>
      ) : null}
      <Group title="Amount">
        <Field
          label="Amount"
          value={amount}
          onChangeText={setAmount}
          placeholder="0"
          keyboardType="decimal-pad"
          autoFocus={!rule}
          selectTextOnFocus
          testID="money-rule-amount"
        />
        <Chips
          options={currencies.map((c) => ({ value: c, label: c }))}
          value={currency}
          onChange={setCurrency}
          label="Currency"
          idPrefix="money-rule-currency"
        />
      </Group>
      <Group title="Category">
        <Chips
          options={choices.map((c) => ({ value: c.id, label: `${c.emoji} ${c.name}` }))}
          value={chosen}
          onChange={setCategoryId}
          label="Category"
          idPrefix="money-rule-category"
        />
      </Group>
      <Group title="Repeats">
        <Chips<Frequency>
          options={frequencyOptions}
          value={frequency}
          onChange={changeFrequency}
          label="Repeats"
          idPrefix="money-rule-frequency"
        />
        {weekly ? (
          <>
            <FieldLabel>On</FieldLabel>
            <Chips
              options={weekdayOptions}
              value={day}
              onChange={setDay}
              label="Weekday"
              idPrefix="money-rule-weekday"
            />
          </>
        ) : (
          <Field
            label="Day of the month, 1 to 31"
            value={day}
            onChangeText={setDay}
            keyboardType="number-pad"
            maxLength={2}
            selectTextOnFocus
            testID="money-rule-day"
          />
        )}
        <DateField label="Starts" value={start} onChange={setStart} testID="money-rule-start" />
        {schedule ? (
          <ThemedText type="footnote" themeColor="textTertiary" testID="money-rule-schedule">
            {`${describeRule(schedule)}${next ? ` · next on ${formatDate(next)}` : ''}`}
          </ThemedText>
        ) : null}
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
    </MoneyScreen>
  );
}
