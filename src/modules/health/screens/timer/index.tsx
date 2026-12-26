import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { Chips } from '@/components/ui/form-fields';
import { ModuleScreen } from '@/components/ui/module-screen';
import { PrimaryButton } from '@/components/ui/primary-button';
import { showSnackbar } from '@/components/ui/snackbar';
import { Spacing } from '@/constants/theme';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { useToday } from '@/hooks/use-today';
import { goBack } from '@/utils/navigation';
import { firstParam } from '@/utils/route-params';

import { Clock } from './components/clock';
import { Card } from '../../components/card';
import { ExerciseThumb } from '../../components/exercise-thumb';
import { HealthPage } from '../../components/health-page';
import { useLogReady } from '../../data/session-queries';
import type { HealthData } from '../../domain/health-data';
import { formatKg } from '../../domain/numbers';
import { inCatalog, muscleList } from '../../exercises/catalog';
import {
  bellFor,
  findReady,
  readyMinutes,
  type ReadyWorkout,
  styleAbout,
  styleNames,
} from '../../exercises/ready';
import { openDone } from '../links';

/** A ready workout: what is in it, which bell for each exercise, then the clock. */
export function TimerScreen() {
  const workout = findReady(firstParam(useLocalSearchParams().id) ?? '');
  if (!workout) {
    return (
      <ModuleScreen id="health-timer" title="Workout">
        <EmptyState title="This workout does not exist" testID="health-timer-gone" />
      </ModuleScreen>
    );
  }
  return (
    <HealthPage id="health-timer" title={workout.title}>
      {(data) => <Ready workout={workout} data={data} />}
    </HealthPage>
  );
}

const amountOf = (reps: number, perSide: boolean | undefined) =>
  reps === 0 ? 'as many as you can' : `${reps} reps${perSide ? ' each side' : ''}`;

function Ready({ workout, data }: { workout: ReadyWorkout; data: HealthData }) {
  const today = useToday();
  const log = useLogReady();
  const guard = useSubmitGuard();
  const { bells } = data.prefs;
  const [kg, setKg] = useState<readonly number[]>(() =>
    workout.stations.map((station) => bellFor(station.load, bells)),
  );
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    activateKeepAwakeAsync('health-timer').catch(() => undefined);
    return () => {
      deactivateKeepAwake('health-timer').catch(() => undefined);
    };
  }, [running]);

  if (running) {
    return (
      <Clock
        workout={workout}
        kg={kg}
        saving={log.isPending}
        onDone={(done, startedAt, leave) =>
          guard((release) =>
            log.mutate(
              { workout, kg, done, startedAt, date: today, bells },
              {
                onSuccess: (id) =>
                  leave(() => {
                    goBack();
                    openDone(id);
                  }),
                onError: () => {
                  release();
                  showSnackbar({ message: 'The workout could not be saved.', tone: 'error' });
                },
              },
            ),
          )
        }
      />
    );
  }
  return (
    <>
      <Card
        title={styleNames[workout.style]}
        value={`${readyMinutes(workout)} min`}
        about={styleAbout[workout.style]}
        testID="health-timer-about">
        <ThemedText type="stateBody">{workout.about}</ThemedText>
      </Card>
      {workout.stations.map((station, index) => {
        const exercise = inCatalog(station.exerciseId);
        return (
          <Card key={station.exerciseId} testID={`health-station-${index}`}>
            <View style={styles.station}>
              <ExerciseThumb id={station.exerciseId} />
              <View style={styles.text}>
                <ThemedText type="action">{exercise?.name ?? ''}</ThemedText>
                <ThemedText type="hint">{amountOf(station.reps, exercise?.perSide)}</ThemedText>
                <ThemedText type="footnote">{muscleList(exercise?.main ?? [])}</ThemedText>
              </View>
            </View>
            {exercise && exercise.weights > 0 ? (
              <Chips
                label={`Bell for ${exercise.name}`}
                options={bells.map((bell) => ({ value: String(bell), label: formatKg(bell) }))}
                value={String(kg[index] ?? 0)}
                onChange={(value) =>
                  setKg(kg.map((old, at) => (at === index ? Number(value) : old)))
                }
                idPrefix={`health-station-${index}-bell`}
                maxRows={1}
              />
            ) : null}
          </Card>
        );
      })}
      <PrimaryButton label="Start" onPress={() => setRunning(true)} testID="health-timer-start" />
    </>
  );
}

const styles = StyleSheet.create({
  station: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  text: { flex: 1, gap: Spacing.half },
});
