import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

import { Card } from '../../../components/card';
import type { WorkoutChange } from '../../../domain/new-workouts';

/** One strength day as it will be, with what is new in it and what goes out. */
export function ChangeCard({ change }: { change: WorkoutChange }) {
  return (
    <Card title={change.title} testID={`health-new-workouts-${change.kind}`}>
      {change.exercises.map((exercise) => (
        <View
          key={exercise.id}
          accessible
          style={styles.row}
          testID={`health-new-workouts-${change.kind}-${exercise.id}`}>
          <View style={styles.name}>
            <ThemedText type="action">{exercise.name}</ThemedText>
            {exercise.isNew ? (
              <ThemedText type="footnote" themeColor="accentText">
                New
              </ThemedText>
            ) : null}
          </View>
          <ThemedText type="hint">{exercise.amount}</ThemedText>
        </View>
      ))}
      {change.out.length > 0 ? (
        <ThemedText type="footnote" testID={`health-new-workouts-${change.kind}-out`}>
          {`Out: ${change.out.join(', ')}`}
        </ThemedText>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  name: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: Spacing.two,
  },
});
