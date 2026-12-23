import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

import { ExerciseThumb } from './exercise-thumb';
import type { HealthData } from '../domain/health-data';
import { doneExercises, lastTime, setLines, trendOf } from '../domain/strength';
import type { Session } from '../domain/types';

const arrows = { up: '▲', same: '', down: '▼' } as const;
const words = {
  up: 'better than last time',
  same: 'same as last time',
  down: 'less than last time',
};

/** What was lifted, exercise by exercise, against the last time. */
export function SetsSummary({ data, session }: { data: HealthData; session: Session }) {
  return (
    <View style={styles.list}>
      {doneExercises(session).map((exercise) => {
        const trend = trendOf(exercise, lastTime(data.sessions, session, exercise));
        const lines = setLines(exercise);
        return (
          <View
            key={exercise.id}
            accessible
            aria-label={[exercise.name, ...lines, trend ? words[trend] : null]
              .filter(Boolean)
              .join(', ')}
            style={styles.row}>
            <ExerciseThumb id={exercise.exerciseId} small />
            <View style={styles.text}>
              <ThemedText type="segment">{exercise.name}</ThemedText>
              {lines.map((line) => (
                <ThemedText key={line} type="hint">
                  {line}
                </ThemedText>
              ))}
            </View>
            {trend ? (
              <ThemedText themeColor={trend === 'up' ? 'accentText' : 'textTertiary'} type="hint">
                {arrows[trend]}
              </ThemedText>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: Spacing.three },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  text: { flex: 1, gap: Spacing.half },
});
