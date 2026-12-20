import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Layout, Spacing } from '@/constants/theme';

import { Field, MultiChips } from '../../components/fields';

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
});
