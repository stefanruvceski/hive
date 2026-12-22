import { type ComponentRef, type RefObject, useState } from 'react';
import type { TextInput } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { DateField } from '@/components/ui/date-field';
import { Chips } from '@/components/ui/form-fields';
import { TextButton } from '@/components/ui/text-button';
import { currencies, formatExact, minorToField, parseAmount, parseRate } from '@/utils/amount';

import { groupAmount } from '../../../domain/splits';
import { UnitField } from '../../components/unit-field';

/** How much, in which currency (with its rate when it isn't the group's), and when. */
export function AmountGroup({
  amountText,
  onAmountText,
  amountInput,
  currency,
  onCurrency,
  rateText,
  onRateText,
  groupCurrency,
  itemsSum,
  date,
  onDate,
}: {
  amountText: string;
  onAmountText: (text: string) => void;
  amountInput: RefObject<ComponentRef<typeof TextInput> | null>;
  currency: string;
  onCurrency: (currency: string) => void;
  rateText: string;
  onRateText: (text: string) => void;
  groupCurrency: string;
  /** What the item lines add up to; 0 when the split is not by item. */
  itemsSum: number;
  date: string;
  onDate: (date: string) => void;
}) {
  const foreign = currency !== groupCurrency;
  const [choosing, setChoosing] = useState(foreign);
  const amount = parseAmount(amountText);
  const rate = parseRate(rateText);
  return (
    <>
      <UnitField
        label="Amount"
        value={amountText}
        onChangeText={onAmountText}
        placeholder="0"
        inputRef={amountInput}
        unit={currency}
        testID="split-expense-amount"
      />
      {itemsSum > (amount ?? 0) ? (
        <TextButton
          label={`Use the items’ total, ${formatExact(itemsSum, currency)}`}
          align="start"
          onPress={() => onAmountText(minorToField(itemsSum))}
          testID="split-expense-use-items"
        />
      ) : null}
      {choosing || foreign ? (
        <Chips
          label="Currency"
          options={currencies.map((c) => ({ value: c, label: c }))}
          value={currency}
          onChange={onCurrency}
          idPrefix="split-expense-currency"
        />
      ) : (
        <TextButton
          label="Paid in another currency"
          align="start"
          onPress={() => setChoosing(true)}
          testID="split-expense-other-currency"
        />
      )}
      {foreign ? (
        <>
          <UnitField
            label={`Exchange rate: 1 ${currency} is`}
            value={rateText}
            onChangeText={onRateText}
            placeholder="0"
            unit={groupCurrency}
            testID="split-expense-rate"
          />
          {amount !== null && rate !== null ? (
            <ThemedText type="footnote" themeColor="textTertiary" testID="split-expense-converted">
              {`Counts as ${formatExact(groupAmount({ amount, rate }), groupCurrency)} in the group.`}
            </ThemedText>
          ) : null}
        </>
      ) : null}
      <DateField label="Date" value={date} onChange={onDate} testID="split-expense-date" />
    </>
  );
}
