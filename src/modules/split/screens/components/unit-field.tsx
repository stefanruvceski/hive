import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Field } from '@/components/ui/form-fields';
import { Layout, Spacing } from '@/constants/theme';

/** A number field with its unit beside it: a currency, "%", "shares". */
export function UnitField({
  unit,
  keyboardType = 'decimal-pad',
  ...field
}: ComponentProps<typeof Field> & { unit: string }) {
  return (
    <View style={styles.row}>
      <View style={styles.field}>
        <Field keyboardType={keyboardType} maxLength={16} {...field} />
      </View>
      <View style={styles.unit}>
        <ThemedText themeColor="textTertiary">{unit}</ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.two },
  field: { flex: 1 },
  // As high as the input, so the unit sits on its line and not on the label's.
  unit: { minHeight: Layout.minTouchAndroid, justifyContent: 'center' },
});
