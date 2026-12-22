import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Chips, Group } from '@/components/ui/form-fields';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { Layout, Spacing } from '@/constants/theme';

import { AmountLeft } from './amount-left';
import { leftToAssign, parseSigned } from '../../../domain/expense-form';
import { UnitField } from '../../components/unit-field';

type Option = { value: string; label: string };

/** One payer, or how much each of several people paid. */
export function PaidBy({
  people,
  payer,
  onPayer,
  several,
  onSeveral,
  amount,
  currency,
}: {
  people: readonly Option[];
  payer: string;
  onPayer: (id: string) => void;
  several: Record<string, string> | null;
  onSeveral: (several: Record<string, string> | null) => void;
  amount: number | null;
  currency: string;
}) {
  const toggle = (on: boolean) => {
    if (on) return onSeveral({});
    // Back to one payer: whoever paid the most of what was typed.
    const [most] = Object.entries(several ?? {}).sort(
      ([, a], [, b]) => (parseSigned(b) ?? 0) - (parseSigned(a) ?? 0),
    );
    if (most && (parseSigned(most[1]) ?? 0) > 0) onPayer(most[0]);
    onSeveral(null);
  };
  return (
    <Group title="Paid by">
      {several === null ? (
        <Chips
          label="Paid by"
          options={people}
          value={payer}
          onChange={onPayer}
          idPrefix="split-expense-payer"
        />
      ) : (
        <>
          {people.map((p) => (
            <UnitField
              key={p.value}
              label={p.label}
              value={several[p.value] ?? ''}
              onChangeText={(text) => onSeveral({ ...several, [p.value]: text })}
              placeholder="0"
              unit={currency}
              testID={`split-expense-paid-${p.value}`}
            />
          ))}
          {amount === null ? null : (
            <AmountLeft
              left={leftToAssign(amount, Object.values(several))}
              currency={currency}
              testID="split-expense-paid-left"
            />
          )}
        </>
      )}
      <View style={styles.switchRow}>
        <ThemedText style={styles.flex}>Several people paid</ThemedText>
        <ToggleSwitch
          value={several !== null}
          onValueChange={toggle}
          label="Several people paid"
          testID="split-expense-several"
        />
      </View>
    </Group>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: Layout.minTouchAndroid,
  },
});
