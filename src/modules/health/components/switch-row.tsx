import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { Layout, Spacing } from '@/constants/theme';

type Props = {
  title: string;
  about?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  testID: string;
};

/** A setting that is on or off, with what it does under its name. */
export function SwitchRow({ title, about, value, onChange, testID }: Props) {
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <ThemedText type="segment">{title}</ThemedText>
        {about ? <ThemedText type="hint">{about}</ThemedText> : null}
      </View>
      <ToggleSwitch label={title} value={value} onValueChange={onChange} testID={testID} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: Layout.minTouchAndroid,
  },
  text: { flex: 1, gap: Spacing.half },
});
