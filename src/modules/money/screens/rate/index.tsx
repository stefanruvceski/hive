import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { SaveButton } from '@/components/ui/save-button';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { useToday } from '@/hooks/use-today';
import { baseCurrency, currencies, parseRate } from '@/utils/amount';
import { goBack } from '@/utils/navigation';

import { useSaveRate } from '../../data/queries';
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
  const save = useSaveRate();
  const guard = useSubmitGuard();
  const editing = edit && foreign.some((code) => code === edit.currency) ? edit : undefined;
  const [currency, setCurrency] = useState<string>(editing?.currency ?? foreign[0] ?? 'EUR');
  const [rate, setRate] = useState(editing ? String(editing.rate) : '');
  const [date, setDate] = useState(editing?.date ?? today);
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const parsed = parseRate(rate);
    if (parsed === null) return setError('Enter the rate as RSD per one unit.');
    if (!isIsoDate(date)) return setError('Enter the date as YYYY-MM-DD.');
    setError(null);
    guard((release) =>
      save.mutate(
        { currency, date, rate: parsed },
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

  return (
    <MoneyScreen
      id="money-rate"
      title={editing ? 'Edit rate' : 'New rate'}
      trailing={<SaveButton onPress={submit} disabled={save.isPending} testID="money-rate-save" />}>
      <Group title="Rate">
        <Chips
          options={foreign.map((code) => ({ value: code, label: code }))}
          value={currency}
          onChange={setCurrency}
          idPrefix="money-rate-currency"
        />
        <Field
          label="Rate, RSD per unit"
          value={rate}
          onChangeText={setRate}
          placeholder="RSD per 1 unit"
          keyboardType="decimal-pad"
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
        {error ? (
          <ThemedText themeColor="danger" role="alert" testID="money-rate-error">
            {error}
          </ThemedText>
        ) : null}
      </Group>
    </MoneyScreen>
  );
}
