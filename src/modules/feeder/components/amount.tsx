import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { FieldLabel } from '@/components/ui/form-fields';
import { StepButton } from '@/components/ui/step-button';
import { Layout, Spacing } from '@/constants/theme';

type Props = {
  label: string;
  value: number;
  min?: number;
  max: number;
  onChange: (value: number) => void;
  testID: string;
};

/** A whole number with − and + beside it. */
export function Amount({ label, value, min = 1, max, onChange, testID }: Props) {
  return (
    <View>
      <FieldLabel>{label}</FieldLabel>
      <View style={styles.row}>
        <StepButton
          label={`${label}: less`}
          glyph="−"
          disabled={value <= min}
          onPress={() => onChange(Math.max(min, value - 1))}
          testID={`${testID}-less`}
        />
        <ThemedText
          type="number"
          aria-label={`${label}: ${value}`}
          accessibilityLiveRegion="polite"
          style={styles.value}
          testID={testID}>
          {value}
        </ThemedText>
        <StepButton
          label={`${label}: more`}
          glyph="+"
          disabled={value >= max}
          onPress={() => onChange(Math.min(max, value + 1))}
          testID={`${testID}-more`}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: Layout.minTouchAndroid,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.one,
  },
  value: { minWidth: Layout.minTouch, textAlign: 'center' },
});
