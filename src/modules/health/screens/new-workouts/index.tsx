import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { FormError } from '@/components/ui/form-error';
import { Field } from '@/components/ui/form-fields';
import { PrimaryButton } from '@/components/ui/primary-button';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { shareText } from '@/components/ui/share-text';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { useToday } from '@/hooks/use-today';
import { goBack } from '@/utils/navigation';
import { firstParam } from '@/utils/route-params';

import { ChangeCard } from './components/change-card';
import { Card } from '../../components/card';
import { HealthPage } from '../../components/health-page';
import { useAccounts } from '../../data/account-queries';
import { useAskNewWorkouts } from '../../data/coach-queries';
import { useCustomExercises, useRemoveWorkouts, useSaveWorkouts } from '../../data/health-queries';
import { serviceMessage } from '../../data/service-error';
import { addDays, mondayOf, weekRange } from '../../domain/days';
import type { HealthData } from '../../domain/health-data';
import { listExercises } from '../../domain/library-search';
import {
  type NewWorkout,
  newWorkoutsMessage,
  newWorkoutsPrompt,
  readNewWorkouts,
  strengthDays,
  workoutChanges,
} from '../../domain/new-workouts';
import { plannedWorkout } from '../../domain/plan';

type When = 'this' | 'next';

/**
 * New exercises for the strength days when the old ones got boring: the user writes what to change,
 * Claude answers in a form Hive reads (here with a key, or through the Claude app and back by
 * paste), and nothing changes before the user has seen it and agreed.
 */
export function NewWorkoutsScreen() {
  const today = useToday();
  const thisMonday = mondayOf(today);
  const asked = firstParam(useLocalSearchParams().week);
  const [when, setWhen] = useState<When>(asked === thisMonday ? 'this' : 'next');
  const [wish, setWish] = useState('');
  const startsOn = when === 'this' ? today : addDays(thisMonday, 7);
  return (
    <HealthPage id="health-new-workouts" title="New workouts">
      {(data) => (
        <>
          <SegmentedControl
            label="From when"
            options={[
              { value: 'this', label: 'From today' },
              { value: 'next', label: 'Next week' },
            ]}
            value={when}
            onChange={setWhen}
            testID="health-new-workouts-when"
          />
          <Request
            key={when}
            data={data}
            startsOn={startsOn}
            today={today}
            wish={wish}
            onWish={setWish}
          />
        </>
      )}
    </HealthPage>
  );
}

type RequestProps = {
  data: HealthData;
  startsOn: string;
  today: string;
  wish: string;
  onWish: (wish: string) => void;
};

function Request({ data, startsOn, today, wish, onWish }: RequestProps) {
  const own = useCustomExercises().data;
  const accounts = useAccounts().data;
  const ask = useAskNewWorkouts();
  const guard = useSubmitGuard();
  const [answer, setAnswer] = useState('');
  const library = listExercises(own ?? []);
  const days = strengthDays(data, startsOn);
  const read =
    answer.trim() === '' ? null : readNewWorkouts(answer, days, library, data.prefs.bells);
  const prompt = () => newWorkoutsPrompt({ data, startsOn, today, wish, library });

  if (days.length === 0) {
    return (
      <Card title="No strength days" testID="health-new-workouts-none">
        <ThemedText type="hint">
          {`The plan of ${weekRange(mondayOf(startsOn))} has no strength day. Add one in Plan first.`}
        </ThemedText>
      </Card>
    );
  }
  return (
    <>
      <Pending data={data} startsOn={startsOn} today={today} />
      <Card
        title="What should change?"
        about="Write it your own way: what got boring, what you like, what hurts, how much time you have. Claude also gets your plan, your bells, what you did lately and every exercise in Hive."
        testID="health-new-workouts-wish-card">
        <Field
          label="Your words"
          value={wish}
          onChangeText={onWish}
          multiline
          maxLength={2000}
          placeholder="Bored of swings and floor press. More pull-ups, legs can stay."
          testID="health-new-workouts-wish"
        />
        {accounts?.coach ? (
          <PrimaryButton
            label={ask.isPending ? 'Thinking…' : 'Ask Claude'}
            disabled={ask.isPending || !own}
            onPress={() =>
              guard((release) =>
                ask.mutate(
                  { prompt: prompt(), model: data.prefs.coachModel },
                  { onSuccess: (text) => setAnswer(text), onSettled: release },
                ),
              )
            }
            testID="health-new-workouts-ask"
          />
        ) : null}
        {accounts && !accounts.coach ? (
          <PrimaryButton
            label="Send to Claude"
            disabled={!own}
            onPress={() => shareText(newWorkoutsMessage(prompt()))}
            testID="health-new-workouts-send"
          />
        ) : null}
        {ask.isError ? (
          <FormError
            message={serviceMessage(ask.error, 'Claude')}
            testID="health-new-workouts-ask-error"
          />
        ) : null}
      </Card>
      {accounts && !accounts.coach ? (
        <Card
          title="Claude’s answer"
          about="Copy the whole answer in the Claude app and paste it here."
          testID="health-new-workouts-answer-card">
          <Field
            label="Answer"
            value={answer}
            onChangeText={setAnswer}
            multiline
            maxLength={20_000}
            placeholder="Paste it here"
            testID="health-new-workouts-answer"
          />
        </Card>
      ) : null}
      {read && !read.ok ? (
        <FormError message={read.message} testID="health-new-workouts-unread" />
      ) : null}
      {read?.ok ? (
        <Preview
          data={data}
          startsOn={startsOn}
          library={library}
          workouts={read.workouts}
          notes={[
            read.why,
            read.untouched.length > 0 && `Stays as it is: ${read.untouched.join(', ')}.`,
            read.unknown.length > 0 && `Not in Hive, left out: ${read.unknown.join(', ')}.`,
          ].filter((note) => typeof note === 'string')}
        />
      ) : null}
      <ThemedText type="footnote">
        Claude sees your strength workouts and your plan, never your name, sleep or weight. It is
        not a doctor.
      </ThemedText>
    </>
  );
}

type PreviewProps = {
  data: HealthData;
  startsOn: string;
  library: ReturnType<typeof listExercises>;
  workouts: readonly NewWorkout[];
  notes: readonly string[];
};

function Preview({ data, startsOn, library, workouts, notes }: PreviewProps) {
  const save = useSaveWorkouts();
  const guard = useSubmitGuard();
  const use = (release: () => void) => {
    const kinds = workouts.map((workout) => workout.kind);
    const before = data.workouts.filter(
      (workout) => workout.startsOn >= startsOn && kinds.includes(workout.kind),
    );
    save.mutate(
      { startsOn, workouts },
      {
        onSuccess: () => {
          showSnackbar({
            message: 'The new workouts are in the plan.',
            actionLabel: 'Undo',
            onAction: () =>
              save.mutate({
                startsOn,
                workouts: kinds.map((kind) => ({ kind, exercises: [] })),
                replaced: before,
              }),
          });
          goBack();
        },
        onError: () => {
          release();
          showSnackbar({ message: 'The workouts were not saved.', tone: 'error' });
        },
      },
    );
  };
  return (
    <>
      {notes.length > 0 ? (
        <Card title="What changes" testID="health-new-workouts-notes">
          {notes.map((note) => (
            <ThemedText key={note} type="stateBody">
              {note}
            </ThemedText>
          ))}
        </Card>
      ) : null}
      {workoutChanges({ data, startsOn, library }, workouts).map((change) => (
        <ChangeCard key={change.kind} change={change} />
      ))}
      <PrimaryButton
        label="Use these workouts"
        disabled={save.isPending}
        onPress={() => guard(use)}
        testID="health-new-workouts-use"
      />
    </>
  );
}

/** What was changed before and not trained yet, with the way back. */
function Pending({ data, startsOn, today }: { data: HealthData; startsOn: string; today: string }) {
  const remove = useRemoveWorkouts();
  // From today on also counts what was changed on an earlier day; next week has only its own.
  const isHere = (day: string) => (startsOn === today ? day <= today : day === startsOn);
  const waiting = strengthDays(data, startsOn).filter(({ kind }) => {
    const workout = plannedWorkout(data, startsOn, kind);
    return workout !== null && isHere(workout.startsOn);
  });
  if (waiting.length === 0) return null;
  return (
    <Card
      title="Already changed"
      about={`${waiting.map((day) => day.title).join(', ')}. You can change them again, or go back to what you did before.`}
      testID="health-new-workouts-pending">
      <TextButton
        label="Put the old exercises back"
        align="start"
        disabled={remove.isPending}
        onPress={() =>
          remove.mutate(
            data.workouts.filter(
              (workout) =>
                isHere(workout.startsOn) && waiting.some(({ kind }) => kind === workout.kind),
            ),
            { onSuccess: () => showSnackbar({ message: 'The old exercises are back.' }) },
          )
        }
        testID="health-new-workouts-restore"
      />
    </Card>
  );
}
