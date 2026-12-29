import { useRef, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ErrorState } from '@/components/ui/error-state';
import { GlassSurface } from '@/components/ui/glass-surface';
import { LoadingState } from '@/components/ui/loading-state';
import { pressFade } from '@/components/ui/press-feedback';
import { ScreenHeader } from '@/components/ui/screen-header';
import { StepButton } from '@/components/ui/step-button';
import { TimePicker } from '@/components/ui/time-picker';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { Wallpaper } from '@/components/ui/wallpaper';
import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';
import { goBack } from '@/utils/navigation';
import { formatTime, parseTime } from '@/utils/time';

import { useReminderPermission } from './use-reminder-permission';
import { requestReminderPermission } from '../../data/reminder-notifications';
import { useReminderSettings, useSaveReminder } from '../../data/reminder-queries';
import { timeOfDayOptions } from '../../domain/habits';
import { type ReminderSetting, shiftTime } from '../../domain/reminders';
import { TextButton } from '../home/components/text-button';

const labelOf = (part: ReminderSetting['timeOfDay']) =>
  timeOfDayOptions.find((option) => option.value === part)?.label ?? part;

/** One reminder per part of the day: on or off, and the time it comes at. */
export function HabitsReminders() {
  const insets = useSafeAreaInsets();
  const { data, isPending, isError, error, refetch } = useReminderSettings();
  const saveReminder = useSaveReminder();
  const { allowed, setAllowed } = useReminderPermission();
  // Set when the user turned a reminder on and the permission was declined.
  const [declined, setDeclined] = useState(false);

  // Optimistic; a failed write rolls back and offers a retry (07 §2).
  const save = (setting: ReminderSetting) =>
    saveReminder.mutate(setting, {
      onError: () =>
        Alert.alert("Couldn't save", 'Your change was not saved. Please try again.', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Try again', onPress: () => save(setting) },
        ]),
    });

  // While the permission prompt is up, another tap on a switch waits for it instead of asking twice.
  const asking = useRef(false);

  const toggle = (setting: ReminderSetting) => {
    if (asking.current) return;
    if (setting.enabled) {
      setDeclined(false);
      save({ ...setting, enabled: false });
      return;
    }
    // Turning one on is what asks for permission.
    asking.current = true;
    const answered = (granted: boolean) => {
      asking.current = false;
      setAllowed(granted);
      setDeclined(!granted);
      if (granted) save({ ...setting, enabled: true });
    };
    requestReminderPermission().then(answered, () => answered(false));
  };

  // One that is on while notifications are off looks fine here and never comes: say so.
  const blocked =
    allowed === false && (declined || (data?.some((setting) => setting.enabled) ?? false));

  return (
    <Wallpaper style={styles.container} testID="habits-reminders-screen">
      <SafeAreaView edges={['top', 'right', 'left']} style={styles.container}>
        <View style={styles.width}>
          <ScreenHeader
            title="Reminders"
            onBack={() => goBack()}
            backTestID="habits-reminders-back"
            titleTestID="habits-reminders-title"
          />
        </View>
        <ScrollView
          contentContainerStyle={[
            styles.width,
            styles.content,
            { paddingBottom: insets.bottom + Spacing.five },
          ]}
          testID="habits-reminders-scroll">
          <ThemedText themeColor="textSecondary" style={styles.intro}>
            A reminder lists what is still waiting in that part of the day: the habits due and your
            open to-dos. Nothing waiting, no reminder. A habit can have a reminder of its own
            instead: set it when you edit the habit.
          </ThemedText>
          {data ? (
            <>
              {blocked && (
                <View style={styles.denied} testID="habits-reminders-denied">
                  <ThemedText role="alert" themeColor="danger">
                    Notifications are turned off for Hive, so reminders can’t be shown.
                  </ThemedText>
                  <TextButton
                    label="Open Settings"
                    onPress={() => void Linking.openSettings()}
                    testID="habits-reminders-open-settings"
                  />
                </View>
              )}
              {data.map((setting) => (
                <ReminderRow
                  key={setting.timeOfDay}
                  setting={setting}
                  onToggle={() => toggle(setting)}
                  onPick={(time) => save({ ...setting, ...time })}
                  onShift={(steps) => save({ ...setting, ...shiftTime(setting, steps) })}
                />
              ))}
            </>
          ) : isError ? (
            <ErrorState
              error={error}
              onRetry={() => void refetch()}
              testID="habits-reminders-error"
            />
          ) : (
            isPending && <LoadingState testID="habits-reminders-loading" />
          )}
        </ScrollView>
      </SafeAreaView>
    </Wallpaper>
  );
}

function ReminderRow({
  setting,
  onToggle,
  onPick,
  onShift,
}: {
  setting: ReminderSetting;
  onToggle: () => void;
  onPick: (time: { hour: number; minute: number }) => void;
  onShift: (steps: -1 | 1) => void;
}) {
  const part = setting.timeOfDay;
  const label = labelOf(part);
  const time = formatTime(setting.hour, setting.minute);
  const [picking, setPicking] = useState(false);
  return (
    <GlassSurface kind="glass" radius={Layout.radius.row} style={styles.card}>
      <View style={styles.row}>
        <ThemedText type="headline">{label}</ThemedText>
        <ToggleSwitch
          value={setting.enabled}
          onValueChange={onToggle}
          label={`${label} reminder`}
          testID={`habits-reminder-${part}-switch`}
        />
      </View>
      {setting.enabled && (
        <View style={styles.row}>
          <ThemedText themeColor="textSecondary">Remind me at</ThemedText>
          <View style={styles.stepper}>
            <StepButton
              glyph="−"
              label={`Earlier ${label} reminder`}
              onPress={() => onShift(-1)}
              testID={`habits-reminder-${part}-earlier`}
            />
            <Pressable
              role="button"
              aria-label={`${label} reminder at ${time}`}
              aria-expanded={picking}
              accessibilityHint="Opens the time picker"
              onPress={() => setPicking(!picking)}
              testID={`habits-reminder-${part}-time`}
              style={({ pressed }) => [styles.time, pressFade(pressed)]}>
              <ThemedText type="headline" themeColor="accentText">
                {time}
              </ThemedText>
            </Pressable>
            <StepButton
              glyph="+"
              label={`Later ${label} reminder`}
              onPress={() => onShift(1)}
              testID={`habits-reminder-${part}-later`}
            />
          </View>
        </View>
      )}
      {setting.enabled && picking && (
        <TimePicker
          value={time}
          onChange={(next) => {
            const parsed = parseTime(next);
            if (parsed) onPick(parsed);
          }}
          onClose={() => setPicking(false)}
          testID={`habits-reminder-${part}-picker`}
        />
      )}
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  width: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Layout.screenMargin,
  },
  content: { gap: Layout.sectionGap },
  intro: { marginHorizontal: Spacing.one },
  card: { paddingHorizontal: Layout.listRow.paddingHorizontal },
  row: {
    flexWrap: 'wrap',
    minHeight: Layout.listRow.minHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Layout.listRow.gap,
  },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  time: {
    minWidth: Layout.minTouchAndroid,
    minHeight: Layout.minTouchAndroid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  denied: { gap: Spacing.one, marginHorizontal: Spacing.one },
});
