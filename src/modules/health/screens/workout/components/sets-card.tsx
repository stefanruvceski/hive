import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Chips } from '@/components/ui/form-fields';
import { Icon } from '@/components/ui/icon';
import { useRipple } from '@/components/ui/press-feedback';
import { TextButton } from '@/components/ui/text-button';
import { Layout, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { Card } from '../../../components/card';
import { type HealthData, ordinarySessions } from '../../../domain/health-data';
import { formatDuration, formatShort } from '../../../domain/numbers';
import {
  addSet,
  dropSet,
  setKg,
  setReps,
  setToFailure,
  stepKg,
} from '../../../domain/session-edit';
import { hintFor, hintText, lastTime } from '../../../domain/strength';
import type { Session, SessionExercise } from '../../../domain/types';

type Props = {
  session: Session;
  exercise: SessionExercise;
  data: HealthData;
  onTick: (set: number, done: boolean) => void;
  /** Gives the workout as it is now, which can be newer than the one on the screen. */
  onEdit: (change: (session: Session) => Session) => void;
};

/** From this text size on, weight and reps go one above the other. */
const STACK_FONT_SCALE = 1.3;
/** On a narrower phone two side by side leave "16 kg" 29 dp, and the text shrinks to 8. */
const STACK_WIDTH = 390;

/** The sets of one exercise: weight, reps, and a check for each. */
export function SetsCard({ session, exercise, data, onTick, onEdit }: Props) {
  const theme = useTheme();
  const ripple = useRipple();
  const { fontScale, width } = useWindowDimensions();
  // One amount has the row to itself on any phone.
  const stacked = fontScale >= STACK_FONT_SCALE || (width < STACK_WIDTH && exercise.weights > 0);
  const { bells } = data.prefs;
  // As the sets were filled in: not from the light bells of a lighter week, unless it knows no other.
  const last =
    lastTime(ordinarySessions(data), session, exercise) ??
    lastTime(data.sessions, session, exercise);
  const hint = hintFor(last, bells);
  const work = exercise.sets.filter((set) => !set.warmup);
  const step = (index: number, change: (now: Session, kg: number, reps: number) => Session) =>
    onEdit((now) => {
      const set = now.exercises.find((entry) => entry.id === exercise.id)?.sets[index];
      return set ? change(now, set.kg, set.reps) : now;
    });
  const askFailure = !exercise.timed && exercise.done && work.length > 0;

  return (
    <Card testID="health-sets">
      {hint ? (
        <ThemedText type="hint" themeColor="textSecondary" testID="health-hint">
          {hintText(hint)}
        </ThemedText>
      ) : null}
      {exercise.sets.map((set, index) => {
        const number = exercise.sets.slice(0, index + 1).filter((entry) => !entry.warmup).length;
        const name = set.warmup ? 'Warm-up' : `Set ${number}`;
        const amount = exercise.timed ? 5 : 1;
        return (
          <View key={index} style={styles.set} testID={`health-set-${index}`}>
            <ThemedText type="label" themeColor="textTertiary" style={styles.number} aria-hidden>
              {set.warmup ? 'W' : number}
            </ThemedText>
            <View style={[styles.amounts, stacked && styles.stacked]}>
              {exercise.weights > 0 ? (
                <Amount
                  value={`${formatShort(set.kg)} kg`}
                  stacked={stacked}
                  name={`${name}, weight`}
                  onStep={(up) =>
                    step(index, (now, kg) =>
                      setKg(now, exercise.id, index, stepKg(exercise, kg, up, bells)),
                    )
                  }
                  testID={`health-set-${index}-kg`}
                />
              ) : null}
              <Amount
                value={exercise.timed ? formatDuration(set.reps) : `${set.reps} reps`}
                stacked={stacked}
                name={`${name}, ${exercise.timed ? 'time' : 'reps'}`}
                onStep={(up) =>
                  step(index, (now, _kg, reps) =>
                    setReps(now, exercise.id, index, reps + (up ? amount : -amount)),
                  )
                }
                testID={`health-set-${index}-reps`}
              />
            </View>
            <Pressable
              role="checkbox"
              aria-checked={set.done}
              aria-label={`${name} done`}
              onPress={() => onTick(index, !set.done)}
              // Never borderless: Android then draws the circle on the parent, and nobody sees it.
              android_ripple={ripple}
              testID={`health-set-${index}-done`}
              style={[
                styles.check,
                { borderColor: set.done ? theme.accent : theme.textQuaternary },
                set.done && { backgroundColor: theme.accent },
              ]}>
              {set.done ? (
                <Icon
                  name={{ ios: 'checkmark', android: 'check', web: 'check' }}
                  size={Layout.control.glyph}
                  tintColor={theme.onAccent}
                />
              ) : null}
            </Pressable>
          </View>
        );
      })}
      <View style={styles.actions}>
        <TextButton
          label="Add set"
          align="start"
          onPress={() => onEdit((now) => addSet(now, exercise.id))}
          testID="health-set-add"
        />
        <TextButton
          label="Remove set"
          align="start"
          disabled={exercise.sets.length < 2}
          onPress={() => onEdit((now) => dropSet(now, exercise.id))}
          testID="health-set-drop"
        />
      </View>
      {askFailure ? (
        <View style={styles.failure}>
          <ThemedText type="segment">Could you do more in the last set?</ThemedText>
          <Chips
            label="Could you do more in the last set?"
            options={[
              { value: 'no', label: 'No, that was all' },
              { value: 'yes', label: 'Yes, a few more' },
            ]}
            value={exercise.toFailure === null ? null : exercise.toFailure ? 'no' : 'yes'}
            onChange={(answer) => onEdit((now) => setToFailure(now, exercise.id, answer === 'no'))}
            idPrefix="health-failure"
          />
        </View>
      ) : null}
    </Card>
  );
}

const { set } = Layout.health;
const STEP_WIDTH = Spacing.five + Spacing.half;
const STEP_SLOP = Layout.minTouchAndroid - STEP_WIDTH;

/** − 16 kg + in one box, made for a sweaty thumb. */
function Amount({
  value,
  name,
  stacked,
  onStep,
  testID,
}: {
  value: string;
  name: string;
  stacked: boolean;
  onStep: (up: boolean) => void;
  testID: string;
}) {
  const theme = useTheme();
  const ripple = useRipple();
  const side = (up: boolean) => (
    <Pressable
      role="button"
      aria-label={`${up ? 'More' : 'Less'}, ${name}`}
      onPress={() => onStep(up)}
      android_ripple={ripple}
      // Towards the number, up to 48 dp.
      hitSlop={up ? { left: STEP_SLOP } : { right: STEP_SLOP }}
      testID={`${testID}-${up ? 'more' : 'less'}`}
      style={styles.step}>
      <ThemedText type="headline" aria-hidden>
        {up ? '+' : '−'}
      </ThemedText>
    </Pressable>
  );
  return (
    <View style={[styles.amount, !stacked && styles.half, { backgroundColor: theme.segmentTrack }]}>
      {side(false)}
      <ThemedText
        type="segmentSelected"
        aria-label={`${name}, ${value}`}
        numberOfLines={1}
        adjustsFontSizeToFit
        style={styles.value}
        testID={testID}>
        {value}
      </ThemedText>
      {side(true)}
    </View>
  );
}

const styles = StyleSheet.create({
  set: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  number: { width: set.number, textAlign: 'center' },
  amounts: { flex: 1, flexDirection: 'row', gap: Spacing.two },
  stacked: { flexDirection: 'column' },
  // Equal halves side by side, so the columns line up.
  half: { flex: 1 },
  amount: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: set.check,
    borderRadius: Layout.radius.row,
    overflow: 'hidden',
  },
  step: {
    width: STEP_WIDTH,
    minHeight: set.check,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: { flex: 1, textAlign: 'center', fontVariant: ['tabular-nums'] },
  check: {
    width: set.check,
    height: set.check,
    borderRadius: set.check / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: { flexDirection: 'row', gap: Spacing.four },
  failure: { gap: Spacing.two },
});
