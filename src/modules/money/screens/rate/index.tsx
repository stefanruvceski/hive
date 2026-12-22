import { useState } from 'react';
import { Alert } from 'react-native';

import { SaveButton } from '@/components/ui/save-button';
import { TextButton } from '@/components/ui/text-button';
import { useFormatDate } from '@/hooks/use-format-date';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { useToday } from '@/hooks/use-today';
import { baseCurrency, currencies, numberToField, parseRate } from '@/utils/amount';
import { goBack } from '@/utils/navigation';

import { useDeleteRate, useSaveRate } from '../../data/queries';
import { isIsoDate } from '../../domain/dates';
import { Chips, Field, Group } from '../components/fields';
import { MoneyScreen } from '../components/money-screen';

const foreign = currencies.filter((code) => code !== baseCurrency);

type Props = {
  /** Editing a saved rate (a row tapped on Rates): its currency, day and value. */
  edit?: { currency: string; date: string; rate: number };
};

/** Add an exchange rate by hand: RSD per one unit of a currency, for a day; or change one. */
export function MoneyRate({ edit }: Props) {
  const today = useToday();
  const formatDate = useFormatDate();
  const save = useSaveRate();
  const remove = useDeleteRate();
  const guard = useSubmitGuard();
  const editing = edit && foreign.some((code) => code === edit.currency) ? edit : undefined;
  const [currency, setCurrency] = useState<string>(editing?.currency ?? foreign[0] ?? 'EUR');
  const [rate, setRate] = useState(editing ? numberToField(editing.rate) : '');
  const [date, setDate] = useState(editing?.date ?? today);
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const parsed = parseRate(rate);
    if (parsed === null) return setError('Enter the rate as RSD per one unit.');
    if (!isIsoDate(date)) return setError('Enter the date as YYYY-MM-DD.');
    setError(null);
    // Moved to another currency or day: the row it was goes, or it would stay behind as a copy.
    const moved = editing && (editing.currency !== currency || editing.date !== date);
    guard((release) =>
      save.mutate(
        {
          currency,
          date,
          rate: parsed,
          replaces: moved ? { currency: editing.currency, date: editing.date } : undefined,
        },
        {
          onSuccess: () => goBack(),
          onError: () => {
            release();
            setError('Could not save. Try again.');
          },
        },
      ),
    );
  };

  const confirmDelete = (row: { currency: string; date: string }) =>
    Alert.alert(
      'Delete this rate?',
      `${row.currency} on ${formatDate(row.date)}. Entries keep the rate they were saved with.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () =>
            remove.mutate(
              { currency: row.currency, date: row.date },
              {
                onSuccess: () => goBack(),
                onError: () => setError('Could not delete. Try again.'),
              },
            ),
        },
      ],
    );

  return (
    <MoneyScreen
      id="money-rate"
      title={editing ? 'Edit rate' : 'New rate'}
      error={error}
      trailing={<SaveButton onPress={submit} disabled={save.isPending} testID="money-rate-save" />}>
      <Group title="Rate">
        <Chips
          options={foreign.map((code) => ({ value: code, label: code }))}
          value={currency}
          onChange={setCurrency}
          label="Currency"
          idPrefix="money-rate-currency"
        />
        <Field
          label={`RSD per 1 ${currency}`}
          value={rate}
          onChangeText={setRate}
          placeholder="0"
          keyboardType="decimal-pad"
          autoFocus={!editing}
          selectTextOnFocus
          testID="money-rate-rate"
        />
        <Field
          label="Date"
          value={date}
          onChangeText={setDate}
          placeholder="YYYY-MM-DD"
          autoCapitalize="none"
          maxLength={10}
          testID="money-rate-date"
        />
      </Group>
      {editing ? (
        <TextButton
          label="Delete rate"
          destructive
          align="start"
          onPress={() => confirmDelete(editing)}
          testID="money-rate-delete"
        />
      ) : null}
    </MoneyScreen>
  );
}
