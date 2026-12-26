import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useEffectEvent, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { ModuleScreen } from '@/components/ui/module-screen';
import { OverflowMenu } from '@/components/ui/overflow-menu';
import { PrimaryButton } from '@/components/ui/primary-button';
import { QueryGate } from '@/components/ui/query-gate';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';
import { Layout, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { doneHaptic, tapHaptic } from '@/lib/haptics';
import { goBack } from '@/utils/navigation';
import { firstParam } from '@/utils/route-params';

import { FinishSheet } from './components/finish-sheet';
import { RestBar } from './components/rest-bar';
import { SetsCard } from './components/sets-card';
import { useLiveWorkout } from './use-live-workout';
import { ExerciseInfoRow } from '../../components/exercise-info-row';
import { ExerciseThumb } from '../../components/exercise-thumb';
import { useHealthData } from '../../data/health-queries';
import { serviceMessage } from '../../data/service-error';
import {
  useDeleteSession,
  useRefreshHealth,
  useRestoreExercise,
  useSession,
} from '../../data/session-queries';
import { useSendToWatch } from '../../data/watch-queries';
import type { HealthData } from '../../domain/health-data';
import { moveExercise, removeExercise, tickSet } from '../../domain/session-edit';
import { currentSet } from '../../domain/strength';
import type { Session } from '../../domain/types';
import { FigureView } from '../../figure/figure-view';
import { openDone, openExercise } from '../links';
import { useEditSession } from '../use-edit-session';

/** Workout mode: one exercise at a time, its sets, the rest between them, and what to lift. */
export function WorkoutScreen() {
  const id = firstParam(useLocalSearchParams().id) ?? '';
  const session = useSession(id);
  const health = useHealthData();
  if (session.data === null) {
    return (
      <ModuleScreen id="health-workout" title="Workout">
        <EmptyState
          title="This workout is gone"
          description="It was deleted, or it belongs to another phone."
          testID="health-workout-gone"
        />
      </ModuleScreen>
    );
  }
  if (!session.data || !health.data) {
    return (
      <ModuleScreen id="health-workout" title="Workout" scrolls={false}>
        <QueryGate queries={[session, health]} id="health-workout">
          {null}
        </QueryGate>
      </ModuleScreen>
    );
  }
  return <Workout key={id} session={session.data} data={health.data} />;
}

function Workout({ session, data }: { session: Session; data: HealthData }) {
  const { edit, isError } = useEditSession(session.id);
  const remove = useDeleteSession();
  const restore = useRestoreExercise();
  const send = useSendToWatch();
  const refresh = useEffectEvent(useRefreshHealth());
  const [index, setIndex] = useState(() => currentSet(session.exercises)?.exercise ?? 0);
  const [rest, setRest] = useState<{ until: number; seconds: number } | null>(null);
  const [finishing, setFinishing] = useState(false);
  // Opened again from its results, to correct the sets: nobody is lifting now.
  const [reopened] = useState(session.finished);
  const exercise = session.exercises[Math.min(index, session.exercises.length - 1)];
  const { restSeconds, liveWorkout } = data.prefs;

  // The screen under this one shows the week: it is read again once, when this one closes.
  useEffect(() => () => refresh(), []);

  /** Starts the rest after a set, and gives back when it ends. */
  const restAfter = (next: Session): number | null => {
    // Nothing to rest for after the last set of the workout.
    const until = currentSet(next.exercises) && !reopened ? Date.now() + restSeconds * 1000 : null;
    setRest(until === null ? null : { until, seconds: restSeconds });
    return until;
  };

  const tick = (set: number, done: boolean) => {
    if (!exercise) return;
    const next = edit((now) => tickSet(now, exercise.id, set, done));
    if (!next) return;
    if (!done) {
      setRest(null);
      return;
    }
    tapHaptic();
    restAfter(next);
    const now = next.exercises.find((entry) => entry.id === exercise.id);
    const position = currentSet(next.exercises);
    if (now?.done && now.timed && position) setIndex(position.exercise);
  };

  // "Set done" on the lock screen: the set that is up, whichever exercise is on the screen.
  const tickCurrent = () => {
    let ticked = index;
    const next = edit((now) => {
      const position = currentSet(now.exercises);
      const up = position ? now.exercises[position.exercise] : undefined;
      if (!position || !up) return now;
      ticked = position.exercise;
      return tickSet(now, up.id, position.set, true);
    });
    if (!next) return null;
    setIndex(currentSet(next.exercises)?.exercise ?? ticked);
    return { session: next, restUntil: restAfter(next) };
  };
  useLiveWorkout({
    session,
    restUntil: rest?.until ?? null,
    // Changing the sets of a finished workout is not a workout.
    shown: liveWorkout && !session.finished,
    onTick: tickCurrent,
  });

  const sendToWatch = () =>
    send.mutate(
      { session, restSeconds },
      {
        onSuccess: () => showSnackbar({ message: 'On your Garmin calendar. Sync the watch.' }),
        onError: (error) =>
          showSnackbar({ message: serviceMessage(error, 'Garmin'), tone: 'error' }),
      },
    );

  const askDelete = () =>
    Alert.alert('Delete this workout?', 'Its sets are deleted too.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          remove.mutate(session.id, {
            onSuccess: () => goBack(),
            onError: () =>
              showSnackbar({ message: 'Could not delete the workout. Try again.', tone: 'error' }),
          }),
      },
    ]);

  const add = () =>
    router.push({ pathname: '/health/add-exercise', params: { session: session.id } });
  const count = session.exercises.length;
  const last = index >= count - 1;

  return (
    <View style={styles.fill}>
      <ModuleScreen
        id="health-workout"
        title={count > 0 ? `Exercise ${Math.min(index + 1, count)} of ${count}` : session.title}
        error={isError ? 'The last change was not saved. Try it again.' : null}
        trailing={
          <OverflowMenu
            label="Workout actions"
            testID="health-workout-menu"
            items={[
              {
                label: 'Add exercise',
                icon: { ios: 'plus', android: 'add', web: 'add' },
                onPress: add,
                testID: 'health-workout-add',
              },
              ...(exercise && index > 0
                ? [
                    {
                      label: 'Do it earlier',
                      icon: {
                        ios: 'arrow.up',
                        android: 'arrow_upward',
                        web: 'arrow_upward',
                      } as const,
                      onPress: () => {
                        edit((now) => moveExercise(now, exercise.id, -1));
                        setIndex(index - 1);
                      },
                      testID: 'health-workout-earlier',
                    },
                  ]
                : []),
              ...(exercise && !last
                ? [
                    {
                      label: 'Do it later',
                      icon: {
                        ios: 'arrow.down',
                        android: 'arrow_downward',
                        web: 'arrow_downward',
                      } as const,
                      onPress: () => {
                        edit((now) => moveExercise(now, exercise.id, 1));
                        setIndex(index + 1);
                      },
                      testID: 'health-workout-later',
                    },
                  ]
                : []),
              ...(exercise
                ? [
                    {
                      label: `Remove ${exercise.name}`,
                      onPress: () => {
                        edit((now) => removeExercise(now, exercise.id));
                        setIndex(Math.max(0, Math.min(index, count - 2)));
                        showSnackbar({
                          message: `${exercise.name} removed.`,
                          actionLabel: 'Undo',
                          onAction: () =>
                            restore.mutate({ sessionId: session.id, exercise, at: index }),
                        });
                      },
                      testID: 'health-workout-remove',
                    },
                  ]
                : []),
              {
                label: 'Send plan to the watch',
                icon: { ios: 'applewatch', android: 'watch', web: 'watch' },
                onPress: sendToWatch,
                testID: 'health-workout-send',
              },
              {
                label: 'Delete workout',
                destructive: true,
                onPress: askDelete,
                testID: 'health-workout-delete',
              },
            ]}
          />
        }>
        {exercise ? (
          <>
            <Steps session={session} index={index} onPick={setIndex} />
            <FigureView
              exerciseId={exercise.exerciseId ?? ''}
              kg={exercise.sets.find((set) => !set.done)?.kg ?? exercise.sets.at(-1)?.kg}
              // The sheet covers it: nothing is drawn that nobody sees.
              playing={!finishing}
              label={`${exercise.name}, shown by a 3D figure`}
              style={styles.figure}
              testID="health-workout-figure"
            />
            <ExerciseInfoRow
              exercise={exercise}
              onOpen={exercise.exerciseId ? () => openExercise(exercise.exerciseId ?? '') : null}
            />
            <SetsCard
              session={session}
              exercise={exercise}
              data={data}
              onTick={tick}
              onEdit={edit}
            />
            {last ? null : (
              <TextButton
                label={`Next: ${session.exercises[index + 1]?.name ?? ''}`}
                onPress={() => setIndex(index + 1)}
                testID="health-workout-next"
              />
            )}
          </>
        ) : (
          <ThemedText type="stateBody">Add the first exercise to begin.</ThemedText>
        )}
        {last || !exercise ? (
          <TextButton label="Add exercise" onPress={add} testID="health-workout-add-more" />
        ) : null}
        <PrimaryButton
          label="Finish workout"
          onPress={() => setFinishing(true)}
          disabled={count === 0}
          testID="health-workout-finish"
        />
        {/* The rest never covers the last button. */}
        {rest ? <View style={styles.restRoom} /> : null}
      </ModuleScreen>
      {rest ? (
        <RestBar
          key={rest.until}
          until={rest.until}
          seconds={rest.seconds}
          onMore={() => setRest({ until: rest.until + 30_000, seconds: rest.seconds + 30 })}
          onEnd={() => {
            doneHaptic();
            setRest(null);
          }}
          onSkip={() => setRest(null)}
        />
      ) : null}
      <FinishSheet
        visible={finishing}
        session={session}
        data={data}
        onClose={(note) => {
          setFinishing(false);
          // Back to tick one more set, or out of the workout: what was written stays with it.
          if (note !== session.note) edit((now) => ({ ...now, note }));
        }}
        onFinished={() => {
          setFinishing(false);
          goBack();
          // A reopened workout has its results right under it.
          if (!reopened) openDone(session.id);
        }}
      />
    </View>
  );
}

/** The exercises of the workout as pictures: which are done, and a way to jump to any. */
function Steps({
  session,
  index,
  onPick,
}: {
  session: Session;
  index: number;
  onPick: (index: number) => void;
}) {
  const theme = useTheme();
  return (
    <FlatList
      horizontal
      data={session.exercises}
      keyExtractor={(exercise) => exercise.id}
      extraData={index}
      showsHorizontalScrollIndicator={false}
      style={styles.steps}
      contentContainerStyle={styles.stepsContent}
      renderItem={({ item, index: at }) => (
        <Pressable
          role="button"
          aria-label={`${item.name}${item.done ? ', done' : ''}`}
          aria-current={at === index}
          onPress={() => onPick(at)}
          testID={`health-step-${at}`}
          style={[
            styles.step,
            { borderColor: at === index ? theme.accentStrong : theme.clear },
            item.done && at !== index && styles.stepDone,
          ]}>
          <ExerciseThumb id={item.exerciseId} small />
        </Pressable>
      )}
      testID="health-workout-steps"
    />
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  restRoom: { height: Layout.health.tabs.height },
  figure: { height: Layout.health.figure.workout },
  steps: { marginHorizontal: -Layout.screenMargin, flexGrow: 0 },
  stepsContent: { paddingHorizontal: Layout.screenMargin, gap: Spacing.one },
  step: { borderWidth: 2, borderRadius: Layout.health.thumb.radius + Spacing.half },
  stepDone: { opacity: 0.5 },
});
