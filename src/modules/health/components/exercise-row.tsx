import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { GlassSurface } from '@/components/ui/glass-surface';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { Layout, Spacing } from '@/constants/theme';

import { ExerciseThumb } from './exercise-thumb';
import type { ListedExercise } from '../domain/library-search';
import { muscleList } from '../exercises/catalog';

const levels = { 1: null, 2: 'Some practice', 3: 'Advanced' } as const;

type Props = {
  exercise: ListedExercise;
  onPress: (exercise: ListedExercise) => void;
};

/** One exercise in the list: its picture, its name and the muscles it is for. */
export function ExerciseRow({ exercise, onPress }: Props) {
  const ripple = useRipple();
  const muscles = exercise.main.length > 0 ? muscleList(exercise.main) : 'Your exercise';
  const level = levels[exercise.level];
  return (
    <GlassSurface kind="glass" radius={Layout.radius.list} blur={false}>
      <Pressable
        role="button"
        aria-label={[exercise.name, muscles, level].filter(Boolean).join(', ')}
        onPress={() => onPress(exercise)}
        android_ripple={ripple}
        testID={`health-exercise-${exercise.id}`}
        style={({ pressed }) => [styles.row, pressFade(pressed)]}>
        <ExerciseThumb id={exercise.looksLike} />
        <View style={styles.text}>
          <ThemedText type="action">{exercise.name}</ThemedText>
          <ThemedText type="hint">{muscles}</ThemedText>
          {level ? <ThemedText type="footnote">{level}</ThemedText> : null}
        </View>
      </Pressable>
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.two,
    paddingRight: Spacing.three,
    borderRadius: Layout.radius.list,
    overflow: 'hidden',
  },
  text: { flex: 1, gap: Spacing.half },
});
