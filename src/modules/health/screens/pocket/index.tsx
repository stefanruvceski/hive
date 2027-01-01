import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { Chips } from '@/components/ui/form-fields';
import { PrimaryButton } from '@/components/ui/primary-button';
import { QueryGate } from '@/components/ui/query-gate';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';
import { useToday } from '@/hooks/use-today';
import { isIsoDate } from '@/utils/iso-date';
import { handOverBook } from '@/utils/made-book';
import { firstParam } from '@/utils/route-params';

import { FlipPreview } from './components/flip-preview';
import { Card } from '../../components/card';
import { HealthPage } from '../../components/health-page';
import { ProgressBar } from '../../components/progress-bar';
import { useCustomExercises } from '../../data/health-queries';
import { useMakePocketBook } from '../../data/pocket-queries';
import { dayName } from '../../domain/days';
import type { HealthData } from '../../domain/health-data';
import { listExercises } from '../../domain/library-search';
import {
  figureKg,
  nextPocketWorkout,
  type PocketWorkout,
  workText,
} from '../../domain/pocket-book';

/** Makes a little book of the next workout: on the reader, flipping its pages moves the figure. */
export function PocketScreen() {
  const today = useToday();
  const asked = firstParam(useLocalSearchParams().date);
  const from = asked && isIsoDate(asked) && asked > today ? asked : today;
  return (
    <HealthPage id="health-pocket" title="Pocket trainer">
      {(data) => <Next data={data} from={from} today={today} />}
    </HealthPage>
  );
}

function Next({ data, from, today }: { data: HealthData; from: string; today: string }) {
  const customs = useCustomExercises();
  const workout = customs.data && nextPocketWorkout(data, from, listExercises(customs.data), today);
  return (
    <QueryGate queries={[customs]} id="health-pocket-own">
      {workout ? (
        <Workout key={workout.date} workout={workout} today={today} />
      ) : (
        <EmptyState
          title="No strength training this week"
          description="Put a strength day in the plan, and its exercises become a little book."
          testID="health-pocket-none"
        />
      )}
    </QueryGate>
  );
}

function Workout({ workout, today }: { workout: PocketWorkout; today: string }) {
  const { exercises } = workout;
  const [shown, setShown] = useState('0');
  const exercise = exercises[Number(shown)];
  const { making, make, cancel } = useMaking(workout);
  return (
    <>
      <ThemedText>
        Leave the phone in the locker. On the e-reader, hold the page button and the figure shows
        you the exercise.
      </ThemedText>
      {exercise ? (
        <FlipPreview
          key={shown}
          figure={exercise.figure}
          kg={figureKg(exercise)}
          name={exercise.name}
        />
      ) : null}
      <Card
        title={workout.title}
        value={dayName(workout.date, today)}
        testID="health-pocket-workout">
        <Chips
          options={exercises.map(({ name }, index) => ({ value: String(index), label: name }))}
          value={shown}
          onChange={setShown}
          idPrefix="health-pocket-exercise"
          label="Exercise to look at"
        />
        {exercise ? <ThemedText type="hint">{workText(exercise)}</ThemedText> : null}
      </Card>
      {making === null ? (
        <PrimaryButton label="Make the book" onPress={make} testID="health-pocket-make" />
      ) : (
        <View>
          <ProgressBar
            title="Drawing the pages"
            label={`${Math.round(making * 100)} %`}
            share={making}
            testID="health-pocket-progress"
          />
          <TextButton label="Cancel" onPress={cancel} testID="health-pocket-cancel" />
        </View>
      )}
    </>
  );
}

/** How far the book is, null when none is being made; leaving the screen stops it. */
function useMaking(workout: PocketWorkout) {
  const { mutate } = useMakePocketBook();
  const focused = useIsFocused();
  const busy = useRef(false);
  const stop = useRef<AbortController | null>(null);
  const [making, setMaking] = useState<number | null>(null);
  useEffect(() => () => stop.current?.abort(), []);
  useEffect(() => {
    // Books opens over this screen: a tap meanwhile would make the book again under its hands.
    if (focused) busy.current = false;
  }, [focused]);
  const make = () => {
    if (busy.current) return;
    busy.current = true;
    const { signal } = (stop.current = new AbortController());
    setMaking(0);
    mutate(
      { workout, signal, onProgress: setMaking },
      {
        onSuccess: (uri) =>
          router.push({
            pathname: '/books/shared/[share]',
            params: { share: handOverBook(uri) },
          }),
        onError: () => {
          busy.current = false;
          if (signal.aborted) return;
          showSnackbar({ message: 'Could not make the book. Try again.', tone: 'error' });
        },
        onSettled: () => setMaking(null),
      },
    );
  };
  return { making, make, cancel: () => stop.current?.abort() };
}
