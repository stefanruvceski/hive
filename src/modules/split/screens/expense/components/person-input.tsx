import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

import { Field } from '../../components/fields';

/** One person's share of an expense: their name, the value for the split method, its unit. */
export function PersonInput({
  name,
  value,
  onChange,
  unit,
  signed = false,
  testID,
}: {
  name: string;
  value: string;
  onChange: (text: string) => void;
  unit: string;
  /** The value may be negative (an adjustment): the decimal pad has no minus key. */
  signed?: boolean;
  testID: string;
}) {
  return (
    <View style={styles.amountRow}>
      <ThemedText style={styles.name} numberOfLines={1}>
        {name}
      </ThemedText>
      <View style={styles.flex}>
        <Field
          label={`${name}, ${unit}`}
          value={value}
          onChangeText={onChange}
          placeholder="0"
          keyboardType={signed ? 'numbers-and-punctuation' : 'decimal-pad'}
          maxLength={16}
          testID={testID}
        />
      </View>
      <ThemedText themeColor="textTertiary">{unit}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  name: { width: 96 },
});
