import { StyleSheet, View } from 'react-native';

import { Field, MultiChips } from '@/components/ui/form-fields';
import { TextButton } from '@/components/ui/text-button';
import { Spacing } from '@/constants/theme';

import { UnitField } from '../../components/unit-field';

export type ItemDraft = { name: string; amount: string; people: string[] };

/** The lines of a split-by-item expense: a name, an amount and who had it. */
export function ItemsEditor({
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
        <View key={i} testID={`split-item-${i}`}>
          <Field
            label={`Item ${i + 1}`}
            value={item.name}
            onChangeText={(name) => update(i, { name })}
            placeholder="Pizza, wine…"
            autoCapitalize="sentences"
            testID={`split-item-${i}-name`}
          />
          <UnitField
            label={`Item ${i + 1} amount`}
            value={item.amount}
            onChangeText={(amount) => update(i, { amount })}
            placeholder="0"
            unit={currency}
            testID={`split-item-${i}-amount`}
          />
          <MultiChips
            label={`Who had item ${i + 1}`}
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
          <TextButton
            label={`Remove item ${i + 1}`}
            destructive
            align="start"
            onPress={() => onChange(items.filter((_, j) => j !== i))}
            testID={`split-item-${i}-remove`}
          />
        </View>
      ))}
      <TextButton
        label="Add item"
        align="start"
        onPress={() =>
          onChange([...items, { name: '', amount: '', people: options.map((o) => o.value) }])
        }
        testID="split-item-add"
      />
    </View>
  );
}

const styles = StyleSheet.create({ items: { gap: Spacing.three } });
