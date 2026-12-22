import { ThemedText } from '@/components/themed-text';
import { Chips, Group, MultiChips } from '@/components/ui/form-fields';
import { formatExact, formatNumber } from '@/utils/amount';

import { AmountLeft } from './amount-left';
import { type ItemDraft, ItemsEditor } from './items-editor';
import { type SplitMethod, splitMethods } from '../../../data/schema';
import { itemsTotal, leftToAssign, percentLeft } from '../../../domain/expense-form';
import { UnitField } from '../../components/unit-field';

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

type Option = { value: string; label: string };

/** How the expense is shared: the method, then what it needs from each person. */
export function SplitEditor({
  people,
  method,
  onMethod,
  checked,
  onChecked,
  inputs,
  onInputs,
  items,
  onItems,
  amount,
  currency,
  missing,
}: {
  people: Option[];
  method: SplitMethod;
  onMethod: (method: SplitMethod) => void;
  checked: readonly string[];
  onChecked: (ids: string[]) => void;
  inputs: Record<string, string>;
  onInputs: (inputs: Record<string, string>) => void;
  items: ItemDraft[];
  onItems: (items: ItemDraft[]) => void;
  amount: number | null;
  currency: string;
  /** Names the group's default split has no part for. */
  missing: readonly string[];
}) {
  const unit = method === 'percent' ? '%' : method === 'shares' ? 'shares' : currency;
  const texts = people.map((p) => inputs[p.value] ?? '');
  const percent = method === 'percent' ? percentLeft(texts) : 0;
  const itemsLeft = method === 'items' && amount !== null ? amount - itemsTotal(items) : 0;
  return (
    <Group title="Split">
      <Chips
        label="How to split"
        options={splitMethods.map((m) => ({ value: m, label: methodLabels[m] }))}
        value={method}
        onChange={onMethod}
        idPrefix="split-expense-method"
      />
      <ThemedText type="footnote" themeColor="textTertiary" testID="split-expense-method-hint">
        {methodHints[method]}
      </ThemedText>
      {missing.length > 0 ? (
        <ThemedText type="footnote" themeColor="danger" testID="split-expense-default-missing">
          {`${missing.join(', ')} joined after this group’s default split was set and has no part yet. Add it here, or change the default in Group settings.`}
        </ThemedText>
      ) : null}
      {method === 'equal' ? (
        <MultiChips
          label="Shared by"
          options={people}
          value={checked}
          onToggle={(id) =>
            onChecked(checked.includes(id) ? checked.filter((x) => x !== id) : [...checked, id])
          }
          idPrefix="split-expense-share"
        />
      ) : method === 'items' ? (
        <ItemsEditor items={items} onChange={onItems} options={people} currency={currency} />
      ) : (
        people.map((p) => (
          <UnitField
            key={p.value}
            label={p.label}
            value={inputs[p.value] ?? ''}
            onChangeText={(text) => onInputs({ ...inputs, [p.value]: text })}
            placeholder="0"
            // The decimal pad has no minus key, which an adjustment may need.
            keyboardType={method === 'adjust' ? 'numbers-and-punctuation' : 'decimal-pad'}
            unit={unit}
            testID={`split-expense-value-${p.value}`}
          />
        ))
      )}
      {method === 'exact' && amount !== null ? (
        <AmountLeft
          left={leftToAssign(amount, texts)}
          currency={currency}
          testID="split-expense-left"
        />
      ) : null}
      {percent !== 0 ? (
        <ThemedText
          type="footnote"
          themeColor={percent < 0 ? 'danger' : 'textSecondary'}
          testID="split-expense-left">
          {percent > 0
            ? `${formatNumber(percent)} % left to assign`
            : `${formatNumber(-percent)} % too much`}
        </ThemedText>
      ) : null}
      {items.length > 0 && itemsLeft !== 0 ? (
        <ThemedText
          type="footnote"
          themeColor={itemsLeft < 0 ? 'danger' : 'textSecondary'}
          testID="split-expense-left">
          {itemsLeft > 0
            ? `${formatExact(itemsLeft, currency)} more than the items: shared in proportion`
            : `The items are ${formatExact(-itemsLeft, currency)} over the amount`}
        </ThemedText>
      ) : null}
    </Group>
  );
}
