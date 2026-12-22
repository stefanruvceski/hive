import { useState } from 'react';
import { Alert } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { PrimaryButton } from '@/components/ui/primary-button';
import { SaveButton } from '@/components/ui/save-button';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';
import { useConfirmDiscard } from '@/hooks/use-confirm-discard';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { useToday } from '@/hooks/use-today';
import {
  amountError,
  baseCurrency,
  currencies,
  formatExact,
  minorToField,
  parseAmount,
  tryRsdMinor,
} from '@/utils/amount';
import { handedOver } from '@/utils/expense-draft';
import { goBack } from '@/utils/navigation';

import { DuplicateHint } from './duplicate-hint';
import { type RateChoice, rateOf, RateFields } from './rate-fields';
import { ReceiptCategory } from './receipt-category';
import { RefundRow } from './refund-row';
import {
  type Category,
  type Entry,
  type Item,
  useCategories,
  useDeleteEntry,
  useEntries,
  useItems,
  useRates,
  useRestoreEntries,
  useSaveEntry,
} from '../../data/queries';
import { useNbsRate } from '../../data/rate-queries';
import type { EntryKind } from '../../data/schema';
import { addDays, isIsoDate } from '../../domain/dates';
import { byRecentUse } from '../../domain/entries';
import { checkItems } from '../../domain/items';
import { type Business, ownerForView, ownerOf, spaceOfOwner } from '../../domain/owners';
import { type RateRow, suggestRate } from '../../domain/rates';
import { receiptIdOf } from '../../domain/receipt-entries';
import { DateField } from '../components/date-field';
import { Chips, Field, Group } from '../components/fields';
import { Gate } from '../components/gate';
import { MoneyScreen } from '../components/money-screen';
import { useMoneyView } from '../components/use-money-view';

const kindOptions = [
  { value: 'expense', label: 'Expense' },
  { value: 'income', label: 'Income' },
  { value: 'payout', label: 'Payout' },
] as const;

/** How far back the categories used last are looked for. */
const recentDays = 90;

type Props = {
  /** Edits this entry. */
  id?: string;
  /** Starts a new entry from this one ("Repeat"). */
  copy?: string;
  /** The day a new entry starts with; today without it. */
  date?: string;
  /** Starts a new entry from what another app handed over (your share of a Split expense). */
  from?: string;
};

/** What the next entry starts with after "Save and add another". */
type Carried = Pick<FormStart, 'kind' | 'date' | 'currency' | 'categoryId'> & {
  owner: string;
  from: string | null;
};

/** Add or edit an entry. With an `id` it edits that entry; without one it adds to the open space. */
export function MoneyEntry({ id, copy, date, from }: Props) {
  const today = useToday();
  const sourceId = id ?? copy;
  // A new entry reads nothing by id: no entry has an empty one.
  const entries = useEntries({ id: sourceId ?? '' });
  const items = useItems({ id: sourceId ?? '' });
  const recent = useEntries({ from: addDays(today, -recentDays) });
  const categories = useCategories();
  const rates = useRates();
  const scope = useMoneyView();
  // Counts the entries added one after another: each starts a fresh form.
  const [added, setAdded] = useState<{ count: number; carried: Carried | null }>({
    count: 0,
    carried: null,
  });
  const queries = [entries, items, categories, rates, ...scope.queries];
  const source = sourceId ? entries.data?.find((row) => row.id === sourceId) : undefined;
  const entry = id ? source : undefined;

  const title = id ? 'Edit entry' : 'New entry';

  if (queries.some((query) => query.data === undefined) || (id && !entry)) {
    return (
      <MoneyScreen id="money-entry" title={title}>
        <Gate queries={queries} id="money-entry">
          <ThemedText testID="money-entry-missing">This entry no longer exists.</ThemedText>
        </Gate>
      </MoneyScreen>
    );
  }
  if (entry && receiptIdOf(entry.sourceRef)) {
    return <ReceiptCategory key={entry.id} entry={entry} categories={categories.data ?? []} />;
  }

  const { carried } = added;
  const given = sourceId ? undefined : handedOver(from);
  const startDate = given ? given.date : date && isIsoDate(date) ? date : today;
  const firstOwner = source ? ownerOf(source) : ownerForView(scope.view);
  const start: FormStart = {
    kind: source?.kind ?? 'expense',
    amountMinor: source?.amountMinor ?? given?.amountMinor ?? null,
    currency: source?.currency ?? given?.currency ?? baseCurrency,
    date: entry?.date ?? startDate,
    note: source?.note ?? given?.title ?? '',
    categoryId: source?.categoryId ?? null,
    items: items.data?.filter((item) => item.entryId === sourceId) ?? [],
    owner: firstOwner,
    businessId: source?.businessId ?? null,
    ...(carried
      ? { ...carried, amountMinor: null, note: '', items: [], businessId: carried.from }
      : {}),
  };
  return (
    <EntryForm
      key={`${sourceId ?? 'new'}-${added.count}`}
      title={title}
      entry={entry}
      start={start}
      categories={chosenFirst(
        byRecentUse(categories.data ?? [], recent.data ?? []),
        start.categoryId,
      )}
      rates={rates.data ?? []}
      businesses={scope.businesses}
      onAnother={(next) => setAdded({ count: added.count + 1, carried: next })}
    />
  );
}

/** The category the form opens with leads the row, so it is in sight without scrolling to it. */
const chosenFirst = (categories: Category[], id: string | null): Category[] => [
  ...categories.filter((category) => category.id === id),
  ...categories.filter((category) => category.id !== id),
];

type FormStart = {
  kind: EntryKind;
  /** Null for an empty field. */
  amountMinor: number | null;
  currency: string;
  date: string;
  note: string;
  categoryId: string | null;
  items: Item[];
  /** `private` or a business id. */
  owner: string;
  businessId: string | null;
};

type FormProps = {
  title: string;
  /** The entry being edited; undefined for a new one. */
  entry: Entry | undefined;
  start: FormStart;
  categories: Category[];
  rates: RateRow[];
  businesses: Business[];
  onAnother: (carried: Carried) => void;
};

// The form owns its fields from the first render, so it mounts only once the data is in.
function EntryForm({ title, entry, start, categories, rates, businesses, onAnother }: FormProps) {
  const today = useToday();
  const save = useSaveEntry();
  const remove = useDeleteEntry();
  const restore = useRestoreEntries();
  const [kind, setKind] = useState<EntryKind>(start.kind);
  const [amount, setAmount] = useState(
    start.amountMinor === null ? '' : minorToField(Math.abs(start.amountMinor)),
  );
  const [refund, setRefund] = useState((start.amountMinor ?? 0) < 0);
  const [currency, setCurrency] = useState(start.currency);
  const [choice, setChoice] = useState<RateChoice>(
    entry && entry.currency !== baseCurrency ? { by: 'saved', rate: entry.rate } : null,
  );
  const [date, setDate] = useState(start.date);
  const [note, setNote] = useState(start.note);
  const [categoryId, setCategoryId] = useState<string | null>(start.categoryId);
  // Items arrive from a Wallet receipt; this form never edits them. An entry that has some keeps them.
  const keptItems = start.items.map((item) => ({
    name: item.name,
    amountMinor: item.amountMinor,
    categoryId: item.categoryId,
  }));
  const hasItems = keptItems.length > 0;
  const [error, setError] = useState<string | null>(null);
  // Who the entry belongs to, and for a payout the business it comes from.
  const live = businesses.filter((b) => !b.archivedAt || b.id === entry?.businessId);
  const [owner, setOwner] = useState(start.owner);
  const [from, setFrom] = useState<string | null>(
    start.businessId ?? (start.owner === 'private' ? (live[0]?.id ?? null) : start.owner),
  );
  const space = spaceOfOwner(owner);
  const leave = useConfirmDiscard({
    kind,
    amount,
    refund,
    currency,
    choice,
    date,
    note,
    categoryId,
    owner,
    from,
  });

  const choices = categories.filter(
    (category) =>
      category.space === space &&
      category.kind === (kind === 'income' ? 'income' : 'expense') &&
      // An archived category the entry already has stays choosable while editing it.
      (!category.archivedAt || (entry !== undefined && category.id === entry.categoryId)),
  );
  const options = choices.map((category) => ({
    value: category.id,
    label: `${category.emoji} ${category.name}`,
  }));
  const chosenCategory = choices.some((c) => c.id === categoryId) ? categoryId : null;

  const foreign = currency !== baseCurrency;
  const nbs = useNbsRate(foreign && isIsoDate(date) ? currency : null, date, today);
  const suggestion = suggestRate(rates, nbs.data ?? null, currency, date);
  const minor = parseAmount(amount);
  const rate = foreign ? rateOf(choice, minor, suggestion) : 1;
  const rsd = minor !== null && rate !== null ? tryRsdMinor(minor, rate) : null;
  const isPayout = kind === 'payout';
  const isRefund = refund && kind === 'expense';

  // A rate belongs to a currency and a day: another one starts from its own suggestion.
  const changeCurrency = (next: string) => {
    if (next === currency) return;
    setCurrency(next);
    setChoice(
      entry && next === entry.currency && next !== baseCurrency && date === entry.date
        ? { by: 'saved', rate: entry.rate }
        : null,
    );
  };
  const changeDate = (next: string) => {
    setDate(next);
    // What the user typed stays; a rate the app filled in follows the day.
    if (next !== date && choice?.by === 'saved') setChoice(null);
  };

  const guard = useSubmitGuard();
  const submit = (another: boolean) => {
    if (minor === null) return setError(amountError(amount));
    if (rate === null) return setError('Enter the exchange rate for this currency.');
    if (rsd === null || rsd === 0) return setError('Check the amount and the exchange rate.');
    if (!isIsoDate(date)) return setError('Pick a date.');
    if (isPayout && !from) return setError('Add a business first (Money › Businesses).');
    if (!isPayout && hasItems) {
      if (!checkItems(minor, keptItems).ok) {
        const sum = keptItems.reduce((total, item) => total + item.amountMinor, 0);
        return setError(`Its items add up to ${formatExact(sum, currency)}, so the amount stays.`);
      }
    } else if (!isPayout && !chosenCategory) {
      return setError('Choose a category.');
    }
    setError(null);
    guard((release) =>
      save.mutate(
        {
          id: entry?.id,
          space: isPayout ? 'business' : space,
          businessId: isPayout ? from : owner === 'private' ? null : owner,
          kind,
          amountMinor: isRefund ? -minor : minor,
          currency,
          rate,
          rateTyped: foreign ? choice?.by === 'typed' : undefined,
          date,
          note,
          categoryId: isPayout ? null : chosenCategory,
          items: isPayout ? [] : keptItems,
        },
        {
          onSuccess: () => {
            if (!another) return leave(() => goBack());
            showSnackbar({ message: `Saved ${formatExact(minor, currency)}` });
            onAnother({ kind, date, currency, categoryId: chosenCategory, owner, from });
          },
          onError: () => {
            release();
            setError('Could not save. Try again.');
          },
        },
      ),
    );
  };

  const confirmDelete = () => {
    if (!entry) return;
    Alert.alert('Delete this entry?', 'It is removed from your totals.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          remove.mutate(entry.id, {
            onSuccess: (removed) => {
              leave(() => goBack());
              showSnackbar({
                message: 'Entry deleted',
                actionLabel: 'Undo',
                onAction: () => restore.mutate(removed),
              });
            },
            onError: () => Alert.alert('Could not delete', 'Nothing was removed. Try again.'),
          }),
      },
    ]);
  };

  return (
    <MoneyScreen
      id="money-entry"
      title={title}
      error={error}
      trailing={
        <SaveButton
          onPress={() => submit(false)}
          disabled={save.isPending}
          testID="money-entry-save"
        />
      }>
      <SegmentedControl
        options={kindOptions}
        value={kind}
        onChange={setKind}
        label="Entry type"
        testID="money-entry-kind"
      />
      {isPayout ? (
        <ThemedText type="footnote" themeColor="textTertiary" testID="money-entry-payout-hint">
          Moves money from a business to Private. It counts once on each side and is never income.
        </ThemedText>
      ) : null}
      {live.length > 0 && !isPayout ? (
        <Group title="Owner">
          <Chips
            options={[
              { value: 'private', label: 'Private' },
              ...live.map((b) => ({ value: b.id, label: b.name })),
            ]}
            value={owner}
            onChange={setOwner}
            label="Owner"
            idPrefix="money-entry-owner"
          />
        </Group>
      ) : null}
      {isPayout ? (
        <Group title="From business">
          {live.length === 0 ? (
            <ThemedText themeColor="textTertiary" testID="money-entry-no-business">
              Add a business first (Money › Businesses).
            </ThemedText>
          ) : (
            <Chips
              options={live.map((b) => ({ value: b.id, label: b.name }))}
              value={from}
              onChange={setFrom}
              label="From business"
              idPrefix="money-entry-from"
            />
          )}
        </Group>
      ) : null}
      <Group>
        <Field
          label="Amount"
          value={amount}
          onChangeText={setAmount}
          placeholder="0"
          keyboardType="decimal-pad"
          autoFocus={!entry}
          selectTextOnFocus
          testID="money-entry-amount"
        />
        <Chips
          options={currencies.map((code) => ({ value: code, label: code }))}
          value={currency}
          onChange={changeCurrency}
          label="Currency"
          idPrefix="money-entry-currency"
        />
        {foreign ? (
          <RateFields
            currency={currency}
            date={date}
            amountMinor={minor}
            choice={choice}
            onChoice={setChoice}
            suggestion={suggestion}
            nbs={nbs}
          />
        ) : null}
        {kind === 'expense' && !hasItems ? <RefundRow value={refund} onChange={setRefund} /> : null}
        {!entry && kind === 'expense' && !refund && rsd !== null ? (
          <DuplicateHint
            amountRsdMinor={rsd}
            date={date}
            space={space}
            businessId={owner === 'private' ? null : owner}
          />
        ) : null}
      </Group>
      {isPayout ? null : (
        <Group title={hasItems ? 'Category (set per item)' : 'Category'}>
          {hasItems ? (
            <ThemedText type="footnote" themeColor="textTertiary">
              Each item has its own category.
            </ThemedText>
          ) : options.length === 0 ? (
            <ThemedText themeColor="textTertiary" testID="money-entry-no-category">
              No categories here yet. Add one in Money settings › Categories.
            </ThemedText>
          ) : (
            <Chips
              options={options}
              value={chosenCategory}
              onChange={setCategoryId}
              label="Category"
              idPrefix="money-entry-category"
            />
          )}
        </Group>
      )}
      <Group>
        <DateField label="Date" value={date} onChange={changeDate} testID="money-entry-date" />
        <Chips
          options={[
            { value: 'today', label: 'Today' },
            { value: 'yesterday', label: 'Yesterday' },
          ]}
          value={date === today ? 'today' : date === addDays(today, -1) ? 'yesterday' : null}
          onChange={(value) => changeDate(value === 'today' ? today : addDays(today, -1))}
          label="Quick date"
          idPrefix="money-entry-day"
        />
      </Group>
      <Group>
        <Field
          label="Note"
          value={note}
          onChangeText={setNote}
          placeholder="Optional"
          returnKeyType="done"
          testID="money-entry-note"
        />
      </Group>
      {entry ? (
        <TextButton
          label="Delete entry"
          destructive
          align="start"
          onPress={confirmDelete}
          testID="money-entry-delete"
        />
      ) : (
        <PrimaryButton
          label="Save and add another"
          onPress={() => submit(true)}
          disabled={save.isPending}
          testID="money-entry-save-another"
        />
      )}
    </MoneyScreen>
  );
}
