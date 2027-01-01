import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { Chips } from '@/components/ui/form-fields';
import { GlassButton } from '@/components/ui/glass-button';
import { PrimaryButton } from '@/components/ui/primary-button';
import { QueryGate } from '@/components/ui/query-gate';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';
import { FigureColors, Layout, Spacing } from '@/constants/theme';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { useToday } from '@/hooks/use-today';
import { firstParam } from '@/utils/route-params';

import { Card } from '../../components/card';
import { Chart } from '../../components/chart';
import { HealthPage } from '../../components/health-page';
import { useExercise } from '../../data/exercise-queries';
import { useCustomExercises } from '../../data/health-queries';
import { useAddToToday } from '../../data/session-queries';
import { dateShort } from '../../domain/days';
import { type HealthData, ordinarySessions } from '../../domain/health-data';
import { listExercises, type ListedExercise } from '../../domain/library-search';
import { formatDuration, formatKg } from '../../domain/numbers';
import { exerciseHistory, hintFor, hintText, lastTime } from '../../domain/strength';
import { muscleList } from '../../exercises/catalog';
import type { Muscle } from '../../exercises/types';
import { FigureView } from '../../figure/figure-view';
import { bestTurn } from '../../figure/thumb';
import { openFigurine, openWorkout } from '../links';

const views = [
  { value: 'front', label: 'Front', turn: 18 },
  { value: 'side', label: 'Side', turn: 90 },
  { value: 'back', label: 'Back', turn: 160 },
] as const;

/** One exercise: the 3D figure doing it, how to do it, and how it has gone so far. */
export function ExerciseScreen() {
  const id = firstParam(useLocalSearchParams().id) ?? '';
  const customs = useCustomExercises();
  const own = customs.data;
  const listed = listExercises(own ?? []).find((entry) => entry.id === id);
  return (
    <HealthPage
      id="health-exercise"
      title={listed?.name ?? 'Exercise'}
      trailing={
        listed?.own ? (
          <GlassButton
            icon={{ ios: 'pencil', android: 'edit', web: 'edit' }}
            label="Edit exercise"
            onPress={() => router.push({ pathname: '/health/own-exercise', params: { id } })}
            testID="health-exercise-edit"
          />
        ) : undefined
      }>
      {(data) =>
        listed ? (
          <Details
            key={id}
            data={data}
            exercise={listed}
            note={own?.find((e) => e.id === id)?.note}
          />
        ) : (
          <QueryGate queries={[customs]} id="health-exercise-own">
            <EmptyState title="This exercise is gone" testID="health-exercise-gone" />
          </QueryGate>
        )
      }
    </HealthPage>
  );
}

function Details({
  data,
  exercise,
  note,
}: {
  data: HealthData;
  exercise: ListedExercise;
  note?: string;
}) {
  const today = useToday();
  const shown = exercise.looksLike;
  const details = useExercise(shown ?? '').data;
  const add = useAddToToday();
  const guard = useSubmitGuard();
  const entry = { exerciseId: exercise.id, name: exercise.name, timed: exercise.timed };
  const now = { id: '', date: today };
  // What a lighter week was done with says nothing about the next bell.
  const last = lastTime(ordinarySessions(data), now, entry) ?? lastTime(data.sessions, now, entry);
  const hint = hintFor(last, data.prefs.bells);
  const usual = hint && hint.kind !== 'reps' ? hint.kg : (hint?.lastKg ?? data.prefs.bells[2]);
  const [playing, setPlaying] = useState(true);
  const [slow, setSlow] = useState(false);
  const [kg, setKg] = useState(usual ?? 16);
  const [look, setLook] = useState<{ turn: number; value: (typeof views)[number]['value'] } | null>(
    null,
  );
  const steps = exercise.own ? [] : (details?.steps ?? []);
  const isBell = exercise.equipment === 'kettlebell';

  return (
    <>
      {shown ? (
        <View>
          <FigureView
            exerciseId={shown}
            kg={kg}
            playing={playing}
            speed={slow ? 0.4 : 1}
            look={look}
            label={`${exercise.name}, shown by a 3D figure. Drag to look around.`}
            style={styles.figure}
            testID="health-figure"
          />
          <View style={styles.controls}>
            <GlassButton
              icon={
                playing
                  ? { ios: 'pause.fill', android: 'pause', web: 'pause' }
                  : { ios: 'play.fill', android: 'play_arrow', web: 'play_arrow' }
              }
              label={playing ? 'Pause' : 'Play'}
              onPress={() => setPlaying(!playing)}
              testID="health-figure-play"
            />
            <GlassButton
              icon={
                slow
                  ? { ios: 'hare', android: 'speed', web: 'speed' }
                  : { ios: 'tortoise', android: 'slow_motion_video', web: 'slow_motion_video' }
              }
              label={slow ? 'Normal speed' : 'Slow motion'}
              onPress={() => setSlow(!slow)}
              testID="health-figure-slow"
            />
          </View>
        </View>
      ) : null}
      {shown ? (
        <SegmentedControl
          label="Look from"
          options={views}
          // Dragging the figure leaves every fixed view; pressing one again goes back to it.
          value={look?.value ?? (bestTurn(exercise.main) > 90 ? 'back' : 'front')}
          onChange={(value) =>
            setLook({ value, turn: views.find((view) => view.value === value)?.turn ?? 0 })
          }
          testID="health-figure-view"
        />
      ) : null}
      <Card testID="health-exercise-muscles">
        <Muscles name="Works" color={FigureColors.main} list={exercise.main} />
        <Muscles name="Helps" color={FigureColors.helping} list={exercise.helping} />
        {exercise.perSide ? <ThemedText type="hint">Count reps for each side.</ThemedText> : null}
      </Card>
      {isBell && shown ? (
        <Card title="Bell" about={hint ? hintText(hint) : undefined} testID="health-exercise-bell">
          <Chips
            label="Bell"
            options={data.prefs.bells.map((bell) => ({
              value: String(bell),
              label: formatKg(bell),
            }))}
            value={String(kg)}
            onChange={(value) => setKg(Number(value))}
            idPrefix="health-bell"
          />
        </Card>
      ) : null}
      {steps.length > 0 ? (
        <Card title="How to" testID="health-exercise-steps">
          {steps.map((step, index) => (
            <View key={step} style={styles.step}>
              <ThemedText type="label" tint="health" style={styles.number}>
                {index + 1}
              </ThemedText>
              <ThemedText type="stateBody" themeColor="textSecondary" style={styles.text}>
                {step}
              </ThemedText>
            </View>
          ))}
        </Card>
      ) : null}
      {note ? (
        <Card title="Your note" testID="health-exercise-note">
          <ThemedText type="stateBody">{note}</ThemedText>
        </Card>
      ) : null}
      <History data={data} exercise={exercise} />
      <PrimaryButton
        label="Add to today’s workout"
        disabled={add.isPending}
        onPress={() =>
          guard((release) =>
            add.mutate(
              { data, date: today, exercise },
              {
                onSuccess: openWorkout,
                onError: () => showSnackbar({ message: 'Could not be added.', tone: 'error' }),
                onSettled: release,
              },
            ),
          )
        }
        testID="health-exercise-add"
      />
    </>
  );
}

function Muscles({ name, color, list }: { name: string; color: string; list: readonly Muscle[] }) {
  if (list.length === 0) return null;
  return (
    <View style={styles.muscles}>
      <View aria-hidden style={[styles.dot, { backgroundColor: color }]} />
      <ThemedText type="segmentSelected">{name}</ThemedText>
      <ThemedText type="hint" style={styles.text}>
        {muscleList(list)}
      </ThemedText>
    </View>
  );
}

function History({ data, exercise }: { data: HealthData; exercise: ListedExercise }) {
  const history = exerciseHistory(data.sessions, {
    exerciseId: exercise.id,
    name: exercise.name,
    timed: exercise.timed,
  });
  const first = history[0];
  const last = history.at(-1);
  if (!first || !last) return null;
  const loaded = history.some((point) => point.kg > 0);
  const best = history.reduce((a, b) =>
    b.kg > a.kg || (b.kg === a.kg && b.reps > a.reps) ? b : a,
  );
  const amount = (value: number) =>
    exercise.timed ? formatDuration(value) : `${Math.round(value)} reps`;
  return (
    <Card
      title="Your progress"
      value={`best ${loaded ? `${formatKg(best.kg)} × ` : ''}${loaded && !exercise.timed ? best.reps : amount(best.reps)}`}
      testID="health-exercise-history">
      <Chart
        kind="line"
        entries={history.map((point) => ({
          key: point.date,
          label: `${dateShort(point.date)}${loaded ? `, ${amount(point.reps)}` : ''}`,
          value: loaded ? point.kg : point.reps,
        }))}
        format={loaded ? formatKg : amount}
        tint="health"
        label={`${exercise.name}, heaviest set`}
        from={dateShort(first.date)}
        to={dateShort(last.date)}
        testID="health-exercise-chart"
      />
      {exercise.looksLike ? (
        <TextButton
          label="Make a figurine of the best one"
          align="start"
          onPress={() => openFigurine(exercise.id)}
          testID="health-exercise-figurine"
        />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  figure: { height: Layout.health.figure.hero },
  controls: { position: 'absolute', right: 0, bottom: 0, gap: Spacing.two },
  muscles: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: Spacing.two },
  dot: {
    width: Layout.health.dot,
    height: Layout.health.dot,
    borderRadius: Layout.health.dot / 2,
  },
  step: { flexDirection: 'row', gap: Spacing.two },
  number: { minWidth: Spacing.three },
  text: { flex: 1 },
});
