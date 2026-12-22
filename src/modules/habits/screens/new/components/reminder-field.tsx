import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { pressFade } from '@/components/ui/press-feedback';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { Layout, Spacing } from '@/constants/theme';

import { TimePicker } from '../../../components/time-picker';
import { requestReminderPermission } from '../../../data/reminder-notifications';
import { TextButton } from '../../home/components/text-button';

type Props = {
  /** `HH:MM`, or undefined without a reminder of its own. */
  value: string | undefined;
  onChange: (time: string | undefined) => void;
  /** On the field; its parts are `${testID}-switch` and `-time`. */
  testID: string;
};

const firstTime = '09:00';

/** A reminder for this habit alone, at its own time. */
export function ReminderField({ value, onChange, testID }: Props) {
  const [picking, setPicking] = useState(false);
  const [blocked, setBlocked] = useState(false);

  const turn = (on: boolean) => {
    setPicking(false);
    onChange(on ? firstTime : undefined);
    if (!on) return setBlocked(false);
    // The time is kept either way: it works as soon as notifications are allowed.
    requestReminderPermission().then(
      (granted) => setBlocked(!granted),
      () => setBlocked(true),
    );
  };

  return (
    <View>
      <View style={styles.row}>
        <ThemedText>Own reminder</ThemedText>
        <ToggleSwitch
          value={value !== undefined}
          onValueChange={turn}
          label="Own reminder"
          testID={`${testID}-switch`}
        />
      </View>
      <ThemedText type="footnote" themeColor="textSecondary">
        At its own time, besides the reminder of its part of the day.
      </ThemedText>
      {value !== undefined && (
        <>
          <Pressable
            role="button"
            aria-label={`Remind me at ${value}`}
            aria-expanded={picking}
            onPress={() => setPicking(!picking)}
            testID={`${testID}-time`}
            style={({ pressed }) => [styles.row, pressFade(pressed)]}>
            <ThemedText themeColor="textSecondary">Remind me at</ThemedText>
            <ThemedText type="headline" themeColor="accentText">
              {value}
            </ThemedText>
          </Pressable>
          {picking && (
            <TimePicker
              value={value}
              onChange={onChange}
              onClose={() => setPicking(false)}
              testID={`${testID}-picker`}
            />
          )}
          {blocked && (
            <View testID={`${testID}-blocked`}>
              <ThemedText type="footnote" themeColor="danger" role="alert">
                Notifications are turned off for Hive, so this reminder can’t be shown.
              </ThemedText>
              <TextButton
                label="Open Settings"
                onPress={() => void Linking.openSettings()}
                testID={`${testID}-settings`}
              />
            </View>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: Layout.minTouchAndroid,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
});
