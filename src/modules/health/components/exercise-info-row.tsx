import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { TextButton } from '@/components/ui/text-button';
import { Spacing } from '@/constants/theme';

import type { SessionExercise } from '../domain/types';
import { inCatalog, muscleList } from '../exercises/catalog';

/** The exercise's name, its muscles, and the way to its instructions. */
export function ExerciseInfoRow({
  exercise,
  onOpen,
}: {
  exercise: SessionExercise;
  onOpen: (() => void) | null;
}) {
  const known = exercise.exerciseId ? inCatalog(exercise.exerciseId) : undefined;
  const about = [
    known ? muscleList(known.main) : null,
    exercise.perSide ? 'each side' : null,
    exercise.weights === 2 ? 'two weights' : null,
  ].filter(Boolean);
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <ThemedText type="stateTitle" role="heading" testID="health-exercise-name">
          {exercise.name}
        </ThemedText>
        {about.length > 0 ? <ThemedText type="hint">{about.join(', ')}</ThemedText> : null}
      </View>
      {onOpen ? <TextButton label="How to" onPress={onOpen} testID="health-exercise-how" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  text: { flex: 1, gap: Spacing.half },
});
