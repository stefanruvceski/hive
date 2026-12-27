import { useEffect, useEffectEvent, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { PrimaryButton } from '@/components/ui/primary-button';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';
import { Layout, Spacing } from '@/constants/theme';
import { useConfirmDiscard } from '@/hooks/use-confirm-discard';
import { announce } from '@/lib/announce';
import { doneHaptic, tapHaptic } from '@/lib/haptics';
import { goBack } from '@/utils/navigation';
import { countLabel } from '@/utils/plural';

import { Card } from '../../../components/card';
import { useCountdown } from '../../../components/use-countdown';
import {
  type ClockState,
  lap,
  nextStretch,
  pauseClock,
  resumeClock,
  startClock,
} from '../../../domain/clock';
import { formatDuration, formatKg } from '../../../domain/numbers';
import { inCatalog } from '../../../exercises/catalog';
import type { ReadyWorkout } from '../../../exercises/ready';
import { FigureView } from '../../../figure/figure-view';

/** Where the clock is, and when the workout began. */
export type Progress = { clock: ClockState; startedAt: string };

type Props = {
  workout: ReadyWorkout;
  /** The bell of each station. */
  kg: readonly number[];
  saving: boolean;
  /** Where an interrupted workout goes on. */
  from: Progress | null;
  /** Called at every step, so nothing is lost when the phone closes the app. */
  onStep: (progress: Progress) => void;
  /**
   * How many times each station was done, and when the clock started. The screen is left through
   * `leave`: any other way asks first, because what was done is saved only at the end.
   */
  onDone: (done: readonly number[], startedAt: string, leave: (go: () => void) => void) => void;
};

/** The clock: what to do now, for how long, and what comes next. */
export function Clock({ workout, kg, saving, from, onStep, onDone }: Props) {
  const [startedAt] = useState(() => from?.startedAt ?? new Date().toISOString());
  const [state, setState] = useState<ClockState>(
    () => from?.clock ?? startClock(workout, Date.now()),
  );
  const step = useEffectEvent((clock: ClockState) => onStep({ clock, startedAt }));
  useEffect(() => step(state), [state]);
  const amrap = workout.style === 'amrap';
  const advance = (counted = true) => {
    const next = nextStretch(state, Date.now(), counted);
    setState(next);
    doneHaptic();
    const name = nameAt(workout, next);
    announce(next.finished ? 'Done' : name);
  };
  const left = useCountdown(
    state.until,
    // What an AMRAP was in the middle of when the time ran out was not finished.
    () => advance(!amrap),
  );
  const stretch = state.stretches[state.at];
  const ready = state.at === -1;
  const station = stretch?.station ?? 0;
  const id = workout.stations[station]?.exerciseId ?? '';
  const exercise = inCatalog(id);
  const reps = workout.stations[station]?.reps ?? 0;
  const paused = state.left !== null;
  const resting = stretch?.kind === 'rest';
  const seconds = paused ? Math.ceil((state.left ?? 0) / 1000) : left;
  const total = state.done.reduce((sum, times) => sum + times, 0);
  const upcoming = state.stretches.slice(state.at + 1).find((entry) => entry.kind === 'work');
  const next = upcoming ? inCatalog(workout.stations[upcoming.station]?.exerciseId ?? '') : null;

  const leave = useConfirmDiscard(state.done, from !== null && total > 0);
  const finish = () => {
    if (total > 0) onDone(state.done, startedAt, leave);
    else leave(goBack);
  };

  if (state.finished) {
    return (
      <Card
        title="Done"
        about={
          total > 0
            ? `${countLabel(total, 'set')} in the bag.`
            : 'Time is up. No set was finished, so there is nothing to save.'
        }
        testID="health-clock-finished">
        <PrimaryButton
          label={total > 0 ? 'Save workout' : 'Close'}
          onPress={finish}
          disabled={saving}
          testID="health-clock-save"
        />
      </Card>
    );
  }
  return (
    <>
      <View style={styles.time} role="timer" accessible aria-label={`${seconds ?? 0} seconds`}>
        <ThemedText type="date" testID="health-clock-phase">
          {paused
            ? 'Paused'
            : ready
              ? 'Get ready'
              : resting
                ? 'Rest'
                : `Round ${(stretch?.round ?? 0) + 1}`}
        </ThemedText>
        <ThemedText style={styles.big} maxFontSizeMultiplier={1.3} testID="health-clock-left">
          {seconds === null ? 'Go' : formatDuration(seconds)}
        </ThemedText>
      </View>
      <FigureView
        exerciseId={id}
        kg={kg[station]}
        playing={!paused && !resting}
        label={`${exercise?.name ?? ''}, shown by a 3D figure`}
        style={styles.figure}
        testID="health-clock-figure"
      />
      <View style={styles.now}>
        <ThemedText type="stateTitle" role="heading" testID="health-clock-exercise">
          {exercise?.name ?? ''}
        </ThemedText>
        <ThemedText type="stateBody">
          {[
            reps > 0 ? `${reps} reps${exercise?.perSide ? ' each side' : ''}` : null,
            exercise && exercise.weights > 0 ? formatKg(kg[station] ?? 0) : null,
          ]
            .filter(Boolean)
            .join(', ')}
        </ThemedText>
        {next && !amrap ? <ThemedText type="hint">{`Next: ${next.name}`}</ThemedText> : null}
      </View>
      {amrap && !ready ? (
        <PrimaryButton
          label="Done, next"
          disabled={paused}
          onPress={() => {
            tapHaptic();
            setState(lap(state, workout.stations.length));
          }}
          testID="health-clock-lap"
        />
      ) : null}
      {stretch && stretch.seconds === null ? (
        <PrimaryButton label="Done, next" onPress={() => advance()} testID="health-clock-next" />
      ) : null}
      <View style={styles.actions}>
        {state.until !== null || paused ? (
          <TextButton
            label={paused ? 'Resume' : 'Pause'}
            onPress={() =>
              setState(paused ? resumeClock(state, Date.now()) : pauseClock(state, Date.now()))
            }
            testID="health-clock-pause"
          />
        ) : null}
        {!amrap ? (
          <TextButton label="Skip" onPress={() => advance(false)} testID="health-clock-skip" />
        ) : null}
        <TextButton
          label="End workout"
          destructive
          disabled={saving}
          onPress={() => {
            finish();
            if (total === 0) {
              showSnackbar({ message: 'No set was finished yet, so nothing was saved.' });
            }
          }}
          testID="health-clock-end"
        />
      </View>
    </>
  );
}

function nameAt(workout: ReadyWorkout, state: ClockState): string {
  const stretch = state.stretches[state.at];
  if (!stretch || stretch.kind === 'rest') return 'Rest';
  return inCatalog(workout.stations[stretch.station]?.exerciseId ?? '')?.name ?? '';
}

const styles = StyleSheet.create({
  time: { alignItems: 'center' },
  big: { fontSize: 72, lineHeight: 80, fontWeight: 700, fontVariant: ['tabular-nums'] },
  figure: { height: Layout.health.figure.workout },
  now: { alignItems: 'center', gap: Spacing.half },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: Spacing.four },
});
