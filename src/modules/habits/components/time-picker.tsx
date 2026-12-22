import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { Platform } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

import { formatTime, parseTime } from '../domain/reminders';

type Props = {
  /** `HH:MM`. */
  value: string;
  onChange: (time: string) => void;
  onClose: () => void;
  testID: string;
};

/** The system's time picker: wheels in place on iOS, the clock dialog on Android. */
export function TimePicker({ value, onChange, onClose, testID }: Props) {
  const theme = useTheme();
  const time = parseTime(value) ?? { hour: 8, minute: 0 };
  return (
    <DateTimePicker
      value={new Date(2026, 0, 1, time.hour, time.minute)}
      mode="time"
      display={Platform.select({ ios: 'spinner', default: 'default' })}
      presentation="dialog"
      // The app writes times as 08:00 everywhere, so the picker does too.
      is24Hour
      locale="en_GB"
      accentColor={theme.accent}
      onValueChange={(_, date) => {
        onChange(formatTime(date.getHours(), date.getMinutes()));
        // The wheels report every turn: they stay until the row is tapped again.
        if (Platform.OS === 'android') onClose();
      }}
      onDismiss={onClose}
      testID={testID}
    />
  );
}
