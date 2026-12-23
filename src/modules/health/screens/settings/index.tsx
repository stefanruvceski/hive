import { type Href, router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Field, Group, LinkRow, MultiChips } from '@/components/ui/form-fields';
import { showSnackbar } from '@/components/ui/snackbar';
import { Spacing } from '@/constants/theme';
import { countLabel } from '@/utils/plural';

import { HealthPage } from '../../components/health-page';
import { Stepper } from '../../components/stepper';
import { SwitchRow } from '../../components/switch-row';
import { useSetPrefs } from '../../data/health-queries';
import { pickOldBackup } from '../../data/old-backup-file';
import { useImportOldBackup } from '../../data/old-import';
import type { HealthData } from '../../domain/health-data';
import { formatDuration, formatShort } from '../../domain/numbers';
import { NotAnOldBackupError } from '../../domain/old-backup';
import { type Targets } from '../../domain/prefs';

const gymBells = [4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 32, 36, 40, 44, 48];

const pages: readonly { title: string; about: string; href: Href; id: string }[] = [
  { title: 'Watch and services', about: 'Garmin, intervals.icu', href: '/health/connections', id: 'connections' }, // prettier-ignore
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
  const set = useSetPrefs();
  const { prefs } = data;
  const { targets } = prefs;
  const change = (part: Partial<Targets>) => set.mutate({ targets: { ...targets, ...part } });

  const toggleBell = (value: string) => {
    const kg = Number(value);
    const bells = prefs.bells.includes(kg)
      ? prefs.bells.filter((bell) => bell !== kg)
      : [...prefs.bells, kg].sort((a, b) => a - b);
    // Without a single bell there would be nothing to suggest.
    if (bells.length > 0) set.mutate({ bells });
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
            canLess={prefs.restSeconds > 15}
            canMore={prefs.restSeconds < 600}
            onLess={() => set.mutate({ restSeconds: prefs.restSeconds - 15 })}
            onMore={() => set.mutate({ restSeconds: prefs.restSeconds + 15 })}
            testID="health-rest-seconds"
          />
          <SwitchRow
            title="Warm-up sets"
            about="At about 40% and 70% of the working weight"
            value={prefs.warmups}
            onChange={(warmups) => set.mutate({ warmups })}
            testID="health-warmups"
          />
          <SwitchRow
            title="Workout on the lock screen"
            about="The current set and the rest, as a notification"
            value={prefs.liveWorkout}
            onChange={(liveWorkout) => set.mutate({ liveWorkout })}
            testID="health-live"
          />
        </View>
      </Group>

      <Group title="What good looks like">
        <View style={styles.rows}>
          <Stepper
            title="Easy swim"
            value={`${targets.easySwimMeters} m`}
            canLess={targets.easySwimMeters > 200}
            onLess={() => change({ easySwimMeters: targets.easySwimMeters - 100 })}
            onMore={() => change({ easySwimMeters: targets.easySwimMeters + 100 })}
            testID="health-target-swim"
          />
          <Stepper
            title="Easy swim, average HR up to"
            value={`${targets.easySwimMaxHr} bpm`}
            onLess={() => change({ easySwimMaxHr: targets.easySwimMaxHr - 1 })}
            onMore={() => change({ easySwimMaxHr: targets.easySwimMaxHr + 1 })}
            testID="health-target-swim-hr"
          />
          <Stepper
            title="Run, at least"
            value={`${targets.runMinMinutes} min`}
            canLess={targets.runMinMinutes > 5}
            canMore={targets.runMinMinutes < targets.runMaxMinutes}
            onLess={() => change({ runMinMinutes: targets.runMinMinutes - 5 })}
            onMore={() => change({ runMinMinutes: targets.runMinMinutes + 5 })}
            testID="health-target-run-min"
          />
          <Stepper
            title="Run, at most"
            value={`${targets.runMaxMinutes} min`}
            canLess={targets.runMaxMinutes > targets.runMinMinutes}
            onLess={() => change({ runMaxMinutes: targets.runMaxMinutes - 5 })}
            onMore={() => change({ runMaxMinutes: targets.runMaxMinutes + 5 })}
            testID="health-target-run-max"
          />
          <Stepper
            title="Run, average HR from"
            value={`${targets.runHrLow} bpm`}
            canMore={targets.runHrLow < targets.runHrHigh - 1}
            onLess={() => change({ runHrLow: targets.runHrLow - 1 })}
            onMore={() => change({ runHrLow: targets.runHrLow + 1 })}
            testID="health-target-run-low"
          />
          <Stepper
            title="Run, average HR to"
            value={`${targets.runHrHigh} bpm`}
            canLess={targets.runHrHigh > targets.runHrLow + 1}
            onLess={() => change({ runHrHigh: targets.runHrHigh - 1 })}
            onMore={() => change({ runHrHigh: targets.runHrHigh + 1 })}
            testID="health-target-run-high"
          />
          <Stepper
            title="Run, never over"
            value={`${targets.runHrCeiling} bpm`}
            canLess={targets.runHrCeiling > targets.runHrHigh}
            onLess={() => change({ runHrCeiling: targets.runHrCeiling - 1 })}
            onMore={() => change({ runHrCeiling: targets.runHrCeiling + 1 })}
            testID="health-target-run-ceiling"
          />
          <Stepper
            title="Sleep a night"
            value={`${formatShort(targets.sleepHours)} h`}
            canLess={targets.sleepHours > 5}
            canMore={targets.sleepHours < 11}
            onLess={() => change({ sleepHours: targets.sleepHours - 0.5 })}
            onMore={() => change({ sleepHours: targets.sleepHours + 0.5 })}
            testID="health-target-sleep"
          />
        </View>
      </Group>

      <WeightGoal
        goal={targets.weightGoalKg}
        onChange={(weightGoalKg) => change({ weightGoalKg })}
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
  const kg = Number(text.trim().replace(',', '.'));
  const empty = text.trim() === '';
  const valid = empty || (kg >= 30 && kg <= 300);
  return (
    <Group title="Weight goal">
      <Field
        label="In kg, empty for none"
        value={text}
        onChangeText={setText}
        onEndEditing={() => {
          if (valid) onChange(empty ? null : kg);
        }}
        keyboardType="decimal-pad"
        placeholder="None"
        error={valid ? undefined : 'Between 30 and 300 kg.'}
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
