import { router } from 'expo-router';
import { FlatList, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { GlassButton } from '@/components/ui/glass-button';
import { TextButton } from '@/components/ui/text-button';
import { Layout, Spacing } from '@/constants/theme';
import { countLabel } from '@/utils/plural';

import { Card } from '../../../../components/card';
import { ExerciseList } from '../../../../components/exercise-list';
import { ExerciseThumb } from '../../../../components/exercise-thumb';
import { type HealthData, isLogged } from '../../../../domain/health-data';
import {
  readyMinutes,
  type ReadyWorkout,
  readyWorkouts,
  styleNames,
} from '../../../../exercises/ready';
import { openExercise, openTimer, openWorkouts } from '../../../links';
import { tabContent, TabHeading, useSyncControl } from '../tab-page';

/** Ready workouts against the clock, then every exercise. */
export function TrainTab({ data }: { data: HealthData }) {
  const refresh = useSyncControl();
  const addOwn = () => router.push('/health/own-exercise');
  return (
    <ExerciseList
      testID="health-train"
      contentContainerStyle={tabContent}
      refreshControl={refresh}
      onPick={(exercise) => openExercise(exercise.id)}
      empty={
        <View style={styles.empty}>
          <ThemedText type="stateBody">Not in the library? Add it as your own.</ThemedText>
          <TextButton label="Add exercise" align="start" onPress={addOwn} testID="health-add-own" />
        </View>
      }
      header={
        <>
          <TabHeading
            title="Train"
            trailing={
              <GlassButton
                icon={{ ios: 'plus', android: 'add', web: 'add' }}
                label="Add your own exercise"
                onPress={addOwn}
                testID="health-own-new"
              />
            }
          />
          <Card
            title="Your workouts"
            value={countLabel(data.sessions.filter(isLogged).length, 'workout')}
            about="Every logged workout, and how each exercise is going."
            onPress={openWorkouts}
            testID="health-workouts-card"
          />
          <Card
            title="Pocket trainer"
            about="Your next strength workout as a little book for an e-reader: how each exercise starts and ends, and its sets."
            onPress={() => router.push('/health/pocket')}
            testID="health-pocket-card"
          />
          <Card
            title="Figurine"
            about="Your best lift as a small statue for a 3D printer, with the weight and the day on its base."
            onPress={() => router.push('/health/figurine')}
            testID="health-figurine-card"
          />
          <ThemedText type="section" role="heading">
            Against the clock
          </ThemedText>
          <FlatList
            horizontal
            data={readyWorkouts}
            keyExtractor={(workout) => workout.id}
            renderItem={({ item }) => <ReadyCard workout={item} />}
            showsHorizontalScrollIndicator={false}
            style={styles.bleed}
            contentContainerStyle={styles.ready}
            testID="health-ready"
          />
          <ThemedText type="section" role="heading">
            Exercises
          </ThemedText>
        </>
      }
    />
  );
}

function ReadyCard({ workout }: { workout: ReadyWorkout }) {
  return (
    <View style={styles.card}>
      <Card onPress={() => openTimer(workout.id)} testID={`health-ready-${workout.id}`}>
        <View style={styles.thumbs}>
          {workout.stations.slice(0, 4).map((station) => (
            <ExerciseThumb key={station.exerciseId} id={station.exerciseId} small />
          ))}
        </View>
        <View style={styles.text}>
          <ThemedText type="action">{workout.title}</ThemedText>
          <ThemedText type="hint">
            {`${styleNames[workout.style]}, ${readyMinutes(workout)} min`}
          </ThemedText>
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  // To the edges of the screen, so cards slide out of sight and not into a wall.
  bleed: { marginHorizontal: -Layout.screenMargin },
  ready: { paddingHorizontal: Layout.screenMargin, gap: Layout.listRow.gap },
  card: { width: Layout.health.ready },
  thumbs: { flexDirection: 'row', gap: Spacing.one },
  text: { gap: Spacing.half },
  empty: { gap: Spacing.one },
});
