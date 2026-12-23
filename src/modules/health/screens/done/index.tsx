import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { TextButton } from '@/components/ui/text-button';
import { Layout, Spacing } from '@/constants/theme';
import { firstParam } from '@/utils/route-params';

import { WatchCard } from './components/watch-card';
import { Card } from '../../components/card';
import { HealthPage } from '../../components/health-page';
import { SetsSummary } from '../../components/sets-summary';
import { Stat, Stats } from '../../components/stat';
import type { HealthData } from '../../domain/health-data';
import { formatMinutes, formatNumber, formatSigned } from '../../domain/numbers';
import {
  doneExercises,
  recordText,
  sessionRecords,
  sessionSets,
  sessionVolume,
  volumeChange,
} from '../../domain/strength';
import type { Session } from '../../domain/types';
import { inCatalog } from '../../exercises/catalog';
import type { Muscle } from '../../exercises/types';
import { FigureView } from '../../figure/figure-view';
import { openShare, openWorkout } from '../links';

/** After a workout: what it came to, its records, and its sets on the way to the watch. */
export function DoneScreen() {
  const id = firstParam(useLocalSearchParams().id) ?? '';
  return (
    <HealthPage id="health-done" title="Workout done">
      {(data) => {
        const session = data.sessions.find((entry) => entry.id === id);
        return session ? (
          <Done data={data} session={session} />
        ) : (
          <EmptyState title="This workout is gone" testID="health-done-gone" />
        );
      }}
    </HealthPage>
  );
}

/** Every muscle the workout was for: the main ones, then those that only helped. */
function musclesOf(session: Session): { main: Muscle[]; helping: Muscle[] } {
  const known = doneExercises(session).flatMap(({ exerciseId }) =>
    exerciseId ? (inCatalog(exerciseId) ?? []) : [],
  );
  const main = [...new Set(known.flatMap((exercise) => exercise.main))];
  const helping = [...new Set(known.flatMap((exercise) => exercise.helping))];
  return { main, helping: helping.filter((muscle) => !main.includes(muscle)) };
}

function Done({ data, session }: { data: HealthData; session: Session }) {
  const volume = sessionVolume(session);
  const change = volumeChange(data.sessions, session);
  const records = sessionRecords(data.sessions, session);
  const seconds =
    session.startedAt && session.finishedAt
      ? (Date.parse(session.finishedAt) - Date.parse(session.startedAt)) / 1000
      : 0;
  return (
    <>
      <FigureView
        exerciseId="bw-calf-raise"
        playing={false}
        spin={18}
        muscles={musclesOf(session)}
        label="The muscles of this workout on a 3D figure"
        style={styles.figure}
        testID="health-done-figure"
      />
      <Card title={session.title} testID="health-done-summary">
        <Stats>
          {volume > 0 ? (
            <Stat
              label="Lifted"
              value={formatNumber(volume)}
              unit="kg"
              note={change === null ? null : `${formatSigned(change)}% vs last time`}
              testID="health-done-lifted"
            />
          ) : null}
          <Stat label="Sets" value={String(sessionSets(session))} />
          {/* A workout logged in one go has no time worth showing. */}
          {seconds > 300 && seconds < 5 * 3600 ? (
            <Stat label="Time" value={formatMinutes(seconds)} />
          ) : null}
          {session.saunaMinutes > 0 ? (
            <Stat label="Sauna" value={`${session.saunaMinutes} min`} />
          ) : null}
        </Stats>
        {records.map(({ exercise, record }) => (
          <ThemedText key={exercise.id} type="action" themeColor="accentText">
            {`Record: ${recordText(exercise, record)}`}
          </ThemedText>
        ))}
      </Card>
      <WatchCard session={session} />
      <Card title="Sets" testID="health-done-sets">
        <SetsSummary data={data} session={session} />
        <TextButton
          label="Change the sets"
          align="start"
          onPress={() => openWorkout(session.id)}
          testID="health-done-edit"
        />
      </Card>
      <View style={styles.actions}>
        <TextButton
          label="Share this workout"
          onPress={() => openShare(session.date)}
          testID="health-done-share"
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  figure: { height: Layout.health.figure.workout },
  actions: { alignItems: 'center', gap: Spacing.two },
});
