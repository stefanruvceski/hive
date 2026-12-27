import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { FieldLabel } from '@/components/ui/form-fields';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { TimePicker } from '@/components/ui/time-picker';
import { Layout } from '@/constants/theme';

type Props = { label: string; value: string; onChange: (time: string) => void; testID: string };

/** A time of day under its label; a tap opens the phone's own picker. */
export function TimeField({ label, value, onChange, testID }: Props) {
  const ripple = useRipple();
  const [open, setOpen] = useState(false);
  return (
    <View>
      <FieldLabel>{label}</FieldLabel>
      <Pressable
        role="button"
        aria-label={`${label}, ${value}`}
        aria-expanded={open}
        onPress={() => setOpen(!open)}
        android_ripple={ripple}
        testID={testID}
        style={({ pressed }) => [styles.time, pressFade(pressed)]}>
        <ThemedText type="number" themeColor="accentText">
          {value}
        </ThemedText>
      </Pressable>
      {open ? (
        <TimePicker
          value={value}
          onChange={onChange}
          onClose={() => setOpen(false)}
          testID={`${testID}-picker`}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  time: { minHeight: Layout.minTouchAndroid, justifyContent: 'center' },
});
