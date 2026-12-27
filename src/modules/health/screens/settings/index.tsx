import { type Href, router } from 'expo-router';
import { useEffect, useEffectEvent, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Field, Group, LinkRow, MultiChips } from '@/components/ui/form-fields';
import { showSnackbar } from '@/components/ui/snackbar';
import { Spacing } from '@/constants/theme';
import { countLabel } from '@/utils/plural';

import { HealthPage } from '../../components/health-page';
import { Stepper } from '../../components/stepper';
import { SwitchRow } from '../../components/switch-row';
import { pickOldBackup } from '../../data/old-backup-file';
import { useImportOldBackup } from '../../data/old-import';
import type { HealthData } from '../../domain/health-data';
import { clamp, formatDuration, formatShort, readKg } from '../../domain/numbers';
import { NotAnOldBackupError } from '../../domain/old-backup';
import { type Targets } from '../../domain/prefs';
import { useChangePrefs } from '../use-change-prefs';

const gymBells = [4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 32, 36, 40, 44, 48];

const REST = { low: 15, high: 600 } as const;

type StepKey = Exclude<keyof Targets, 'weightGoalKg'>;
const steps: readonly { key: StepKey; title: string; unit: string; by: number; id: string }[] = [
  { key: 'easySwimMeters', title: 'Easy swim', unit: 'm', by: 100, id: 'swim' },
  {
    key: 'easySwimMaxHr',
    title: 'Easy swim, average HR up to',
    unit: 'bpm',
    by: 1,
    id: 'swim-hr',
  },
  { key: 'runMinMinutes', title: 'Run, at least', unit: 'min', by: 5, id: 'run-min' },
  { key: 'runMaxMinutes', title: 'Run, at most', unit: 'min', by: 5, id: 'run-max' },
  { key: 'runHrLow', title: 'Run, average HR from', unit: 'bpm', by: 1, id: 'run-low' },
  { key: 'runHrHigh', title: 'Run, average HR to', unit: 'bpm', by: 1, id: 'run-high' },
  { key: 'runHrCeiling', title: 'Run, never over', unit: 'bpm', by: 1, id: 'run-ceiling' },
  { key: 'sleepHours', title: 'Sleep a night', unit: 'h', by: 0.5, id: 'sleep' },
];

/** The lowest and the highest each target can be, next to the others. */
const limitsOf = (targets: Targets): Record<StepKey, readonly [number, number]> => ({
  easySwimMeters: [200, Infinity],
  easySwimMaxHr: [1, Infinity],
  runMinMinutes: [5, targets.runMaxMinutes],
  runMaxMinutes: [targets.runMinMinutes, Infinity],
  runHrLow: [1, targets.runHrHigh - 1],
  runHrHigh: [targets.runHrLow + 1, Infinity],
  runHrCeiling: [targets.runHrHigh, Infinity],
  sleepHours: [5, 11],
});

const pages: readonly { title: string; about: string; href: Href; id: string }[] = [
  {
    title: 'Watch and services',
    about: 'Garmin, intervals.icu',
    href: '/health/connections',
    id: 'connections',
  },
  { title: 'Rings and targets', about: 'Day and week', href: '/health/goals', id: 'goals' },
  { title: 'Reminders', about: 'What and when', href: '/health/reminders', id: 'reminders' },
  { title: 'Sections', about: 'Order and visibility', href: '/health/sections', id: 'sections' },
  { title: 'Weekly plan', about: 'Every week', href: '/health/plan', id: 'plan' },
];

export function HealthSettingsScreen() {
  return (
    <HealthPage id="health-settings" title="Health settings">
      {(data) => <Settings data={data} />}
    </HealthPage>
  );
}

function Settings({ data }: { data: HealthData }) {
  const set = useChangePrefs();
  const { prefs } = data;
  const { targets } = prefs;
  // From what it is now, and never past its end: quick taps can come before the button is off.
  const step = (key: StepKey, by: number) =>
    set(({ targets: now }) => ({
      targets: { ...now, [key]: clamp(now[key] + by, ...limitsOf(now)[key]) },
    }));
  const rest = (by: number) =>
    set((now) => ({ restSeconds: clamp(now.restSeconds + by, REST.low, REST.high) }));

  const toggleBell = (value: string) => {
    const kg = Number(value);
    set((now) => {
      const bells = now.bells.includes(kg)
        ? now.bells.filter((bell) => bell !== kg)
        : [...now.bells, kg].sort((a, b) => a - b);
      // Without a single bell there would be nothing to suggest.
      return bells.length > 0 ? { bells } : {};
    });
  };

  return (
    <>
      <Group>
        {pages.map((page) => (
          <LinkRow
            key={page.id}
            title={page.title}
            value={page.about}
            onPress={() => router.push(page.href)}
            testID={`health-settings-${page.id}`}
          />
        ))}
      </Group>

      <View style={styles.block}>
        <ThemedText type="listHeader" role="heading">
          Your kettlebells, kg
        </ThemedText>
        <MultiChips
          label="Your kettlebells"
          options={gymBells.map((bell) => ({ value: String(bell), label: String(bell) }))}
          value={prefs.bells.map(String)}
          onToggle={toggleBell}
          idPrefix="health-bells"
        />
        <ThemedText type="footnote">Only these are ever suggested.</ThemedText>
      </View>

      <Group title="Strength workouts">
        <View style={styles.rows}>
          <Stepper
            title="Rest between sets"
            value={formatDuration(prefs.restSeconds)}
            canLess={prefs.restSeconds > REST.low}
            canMore={prefs.restSeconds < REST.high}
            onLess={() => rest(-15)}
            onMore={() => rest(15)}
            testID="health-rest-seconds"
          />
          <SwitchRow
            title="Warm-up sets"
            about="At about 40% and 70% of the working weight"
            value={prefs.warmups}
            onChange={(warmups) => set(() => ({ warmups }))}
            testID="health-warmups"
          />
          <SwitchRow
            title="Workout on the lock screen"
            about="The current set and the rest, as a notification"
            value={prefs.liveWorkout}
            onChange={(liveWorkout) => set(() => ({ liveWorkout }))}
            testID="health-live"
          />
        </View>
      </Group>

      <Group title="What good looks like">
        <View style={styles.rows}>
          {steps.map(({ key, title, unit, by, id }) => {
            const [low, high] = limitsOf(targets)[key];
            return (
              <Stepper
                key={key}
                title={title}
                value={`${formatShort(targets[key])} ${unit}`}
                canLess={targets[key] > low}
                canMore={targets[key] < high}
                onLess={() => step(key, -by)}
                onMore={() => step(key, by)}
                testID={`health-target-${id}`}
              />
            );
          })}
        </View>
      </Group>

      <WeightGoal
        goal={targets.weightGoalKg}
        onChange={(weightGoalKg) => set((now) => ({ targets: { ...now.targets, weightGoalKg } }))}
      />
      <OldBackup />
    </>
  );
}

function WeightGoal({
  goal,
  onChange,
}: {
  goal: number | null;
  onChange: (goal: number | null) => void;
}) {
  const [text, setText] = useState(goal === null ? '' : String(goal).replace('.', ','));
  const kg = readKg(text);
  const empty = text.trim() === '';
  const valid = empty || kg !== null;
  const store = () => {
    if (valid && kg !== goal) onChange(kg);
  };
  // Back takes the field away without a word about its end.
  const flush = useEffectEvent(store);
  useEffect(() => () => flush(), []);
  return (
    <Group title="Weight goal">
      <Field
        label="In kg, empty for none"
        value={text}
        onChangeText={setText}
        onEndEditing={store}
        keyboardType="decimal-pad"
        placeholder="None"
        error={valid ? undefined : 'Between 20 and 400 kg.'}
        testID="health-weight-goal"
      />
    </Group>
  );
}

/** History from the first Health app, from its backup file. */
function OldBackup() {
  const load = useImportOldBackup();
  const start = () => {
    pickOldBackup()
      .then((file) => {
        if (file === null) return;
        load.mutate(file, {
          onSuccess: (counts) =>
            showSnackbar({
              message: `Imported ${countLabel(counts.workouts, 'workout')}, ${countLabel(counts.activities, 'watch workout')} and ${countLabel(counts.weights, 'weight')}.`,
            }),
          onError: (error) =>
            showSnackbar({
              message:
                error instanceof NotAnOldBackupError
                  ? error.message
                  : 'The file could not be imported. Nothing was changed.',
              tone: 'error',
            }),
        });
      })
      .catch(() => showSnackbar({ message: 'The file could not be opened.', tone: 'error' }));
  };
  return (
    <Group title="From the first Health app">
      <LinkRow
        title={load.isPending ? 'Importing…' : 'Import its backup'}
        value="stride-backup.json"
        onPress={() =>
          Alert.alert(
            'Import the old backup?',
            'Its plan and targets replace the ones here. Workouts, weights and nights are added to yours.',
            [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Choose file', onPress: start },
            ],
          )
        }
        testID="health-import"
      />
    </Group>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.two },
  rows: { paddingVertical: Spacing.two, gap: Spacing.three },
});
