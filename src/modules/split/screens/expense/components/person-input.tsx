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
  testID,
}: {
  name: string;
  value: string;
  onChange: (text: string) => void;
  unit: string;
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
          keyboardType="numbers-and-punctuation"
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
