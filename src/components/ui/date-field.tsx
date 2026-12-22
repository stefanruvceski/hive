import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { FieldLabel } from '@/components/ui/form-fields';
import { Icon } from '@/components/ui/icon';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { Layout, Spacing } from '@/constants/theme';
import { useFormatDate } from '@/hooks/use-format-date';
import { useTheme } from '@/hooks/use-theme';
import { toIsoDate } from '@/utils/format-date';
import { isIsoDate, isoToDate } from '@/utils/iso-date';

/** A day in the user's date format, under its label; tapping it opens the calendar (inline on iOS, a dialog on Android). */
export function DateField({
  value,
  onChange,
  label,
  testID,
}: {
  value: string;
  onChange: (date: string) => void;
  label: string;
  testID: string;
}) {
  const theme = useTheme();
  const ripple = useRipple();
  const formatDate = useFormatDate();
  const [open, setOpen] = useState(false);
  const shown = formatDate(value);
  return (
    <View style={styles.field}>
      <FieldLabel>{label}</FieldLabel>
      <Pressable
        role="button"
        aria-label={`${label}, ${shown}`}
        aria-expanded={open}
        onPress={() => setOpen(!open)}
        android_ripple={ripple}
        testID={testID}
        style={({ pressed }) => [styles.row, pressFade(pressed)]}>
        <ThemedText themeColor="accentText">{shown}</ThemedText>
        <Icon
          name={{ ios: 'calendar', android: 'calendar_today', web: 'calendar_today' }}
          size={Layout.today.labelGlyph + Spacing.one}
          tintColor={theme.accentText}
        />
      </Pressable>
      {open ? (
        <DateTimePicker
          value={isIsoDate(value) ? isoToDate(value) : new Date()}
          mode="date"
          display="inline"
          presentation="dialog"
          accentColor={theme.accent}
          onValueChange={(_, date) => {
            onChange(toIsoDate(date));
            setOpen(false);
          }}
          onDismiss={() => setOpen(false)}
          testID={`${testID}-picker`}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { paddingTop: Spacing.one },
  row: {
    minHeight: Layout.minTouchAndroid,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
});
