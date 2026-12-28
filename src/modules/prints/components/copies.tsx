import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Group } from '@/components/ui/form-fields';
import { StepButton } from '@/components/ui/step-button';

/** One cassette of postcards. */
const MAX_COPIES = 18;

type Props = {
  copies: number;
  onChange: (copies: number) => void;
  /** Prefix of the test ids: `<idPrefix>-fewer`, `-copies`, `-more`. */
  idPrefix: string;
};

/** How many times a sheet is printed. */
export function Copies({ copies, onChange, idPrefix }: Props) {
  return (
    <Group title="Copies">
      <View style={styles.steps}>
        <StepButton
          label="Fewer copies"
          glyph="−"
          disabled={copies <= 1}
          onPress={() => onChange(copies - 1)}
          testID={`${idPrefix}-fewer`}
        />
        <ThemedText type="headline" aria-live="polite" testID={`${idPrefix}-copies`}>
          {copies}
        </ThemedText>
        <StepButton
          label="More copies"
          glyph="+"
          disabled={copies >= MAX_COPIES}
          onPress={() => onChange(copies + 1)}
          testID={`${idPrefix}-more`}
        />
      </View>
    </Group>
  );
}

const styles = StyleSheet.create({
  steps: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
