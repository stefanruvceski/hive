import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { PrimaryButton } from '@/components/ui/primary-button';
import { Fonts, Layout, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { normalizeDecimal, numberToField } from '@/utils/amount';

import { TextButton } from './text-button';
import { BottomSheet } from '../../../components/bottom-sheet';
import { StepButton } from '../../../components/step-button';
import { amountStep, formatAmount, quickAmounts } from '../../../domain/goal';

type Props = {
  visible: boolean;
  title: string;
  unit?: string | null;
  target: number;
  /** A habit to quit: the target is a limit. */
  quit?: boolean;
  /** What is logged for the day, if anything. Mount with a new `key` per opening. */
  amount?: number;
  onSave: (amount: number) => void;
  onClear: () => void;
  onClose: () => void;
};

const round = (value: number) => Number(value.toFixed(2));

/** Log how much of a measurable habit was done on a day: a number, steps, and Save or Clear. */
export function AmountSheet({
  visible,
  title,
  unit,
  target,
  quit = false,
  amount,
  onSave,
  onClear,
  onClose,
}: Props) {
  const theme = useTheme();
  const [text, setText] = useState(amount === undefined ? '' : numberToField(amount));
  const value = text.trim() === '' ? Number.NaN : Number(normalizeDecimal(text));
  const valid = Number.isFinite(value) && value >= 0;
  const step = amountStep(target);
  const current = valid ? value : 0;
  const set = (next: number) => setText(numberToField(round(Math.max(0, next))));
  const save = () => {
    if (valid) onSave(value);
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} id="habits-amount">
      <ThemedText type="headline" role="heading">
        {title}
      </ThemedText>
      <ThemedText type="footnote" themeColor="textSecondary">
        {quit ? 'Limit' : 'Target'}: {formatAmount(target, unit)}
      </ThemedText>
      <View style={styles.row}>
        <StepButton
          label="Less"
          glyph="−"
          onPress={() => set(current - step)}
          testID="habits-amount-minus"
        />
        <TextInput
          value={text}
          onChangeText={setText}
          onSubmitEditing={save}
          placeholder="0"
          placeholderTextColor={theme.textQuaternary}
          selectionColor={theme.accent}
          cursorColor={theme.accent}
          aria-label="Amount"
          keyboardType="decimal-pad"
          autoFocus
          selectTextOnFocus
          style={[styles.input, { color: theme.text, borderColor: theme.controlBorder }]}
          maxLength={10}
          testID="habits-amount-input"
        />
        <StepButton
          label="More"
          glyph="+"
          onPress={() => set(current + step)}
          testID="habits-amount-plus"
        />
      </View>
      {unit ? (
        <ThemedText type="footnote" themeColor="textSecondary" style={styles.unit}>
          {unit}
        </ThemedText>
      ) : null}
      <View style={styles.actions}>
        {quickAmounts(target, current, quit).map((quick, index) => (
          <TextButton
            key={quick.label}
            label={quick.label}
            onPress={() => set(quick.amount)}
            testID={`habits-amount-quick-${index}`}
          />
        ))}
      </View>
      <PrimaryButton label="Save" onPress={save} disabled={!valid} testID="habits-amount-save" />
      <View style={styles.actions}>
        <TextButton label="Cancel" onPress={onClose} testID="habits-amount-cancel" />
        {amount !== undefined && (
          <TextButton label="Clear" destructive onPress={onClear} testID="habits-amount-clear" />
        )}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  // ThemedText's `number` type (26, bold); a TextInput can't use ThemedText.
  input: {
    flex: 1,
    minHeight: Layout.minTouchAndroid,
    borderWidth: 1,
    borderRadius: Layout.listRow.icon.radius,
    textAlign: 'center',
    fontFamily: Fonts.sans,
    fontSize: 26,
    fontWeight: 700,
  },
  unit: {
    textAlign: 'center',
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
});
