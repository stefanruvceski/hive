import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { StepButton } from '@/components/ui/step-button';
import { Spacing } from '@/constants/theme';

type Props = {
  title: string;
  /** Formatted: "150 min". */
  value: string;
  onLess: () => void;
  onMore: () => void;
  canLess?: boolean;
  canMore?: boolean;
  testID: string;
};

/** A number that goes up and down in steps, with its name before it. */
export function Stepper({
  title,
  value,
  onLess,
  onMore,
  canLess = true,
  canMore = true,
  testID,
}: Props) {
  return (
    <View style={styles.row} testID={testID}>
      <View style={styles.text}>
        <ThemedText type="segment">{title}</ThemedText>
        <ThemedText type="hint" role="status" testID={`${testID}-value`}>
          {value}
        </ThemedText>
      </View>
      <StepButton
        label={`Less, ${title}`}
        glyph="−"
        disabled={!canLess}
        onPress={onLess}
        testID={`${testID}-less`}
      />
      <StepButton
        label={`More, ${title}`}
        glyph="+"
        disabled={!canMore}
        onPress={onMore}
        testID={`${testID}-more`}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  text: { flex: 1, gap: Spacing.half },
});
