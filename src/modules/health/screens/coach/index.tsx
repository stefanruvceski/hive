import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { FormError } from '@/components/ui/form-error';
import { Field } from '@/components/ui/form-fields';
import { PrimaryButton } from '@/components/ui/primary-button';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { shareText } from '@/components/ui/share-text';
import { TextButton } from '@/components/ui/text-button';
import { Spacing } from '@/constants/theme';
import { useToday } from '@/hooks/use-today';
import { isIsoDate } from '@/utils/iso-date';
import { firstParam } from '@/utils/route-params';

import { Card } from '../../components/card';
import { CoachText } from '../../components/coach-text';
import { HealthPage } from '../../components/health-page';
import { useAccounts } from '../../data/account-queries';
import { coachPrompt, useAskCoach, useKeepCoachAnswer } from '../../data/coach-queries';
import { type CoachNote, useCoachNotes } from '../../data/health-queries';
import { serviceMessage } from '../../data/service-error';
import { chatMessage, type CoachKind } from '../../domain/coach';
import { dayName, mondayOf, weekRange } from '../../domain/days';
import type { HealthData } from '../../domain/health-data';
import { openConnections } from '../links';

/** The coach: with a key it answers here, without one through the Claude app and back. */
export function CoachScreen() {
  const params = useLocalSearchParams();
  const today = useToday();
  const [kind, setKind] = useState<CoachKind>(firstParam(params.kind) === 'week' ? 'week' : 'day');
  const asked = firstParam(params.date);
  const day = asked && isIsoDate(asked) && asked <= today ? asked : today;
  const date = kind === 'week' ? mondayOf(day) : day;
  return (
    <HealthPage id="health-coach" title="Coach">
      {(data) => (
        <>
          <SegmentedControl
            label="What to review"
            options={[
              { value: 'day', label: 'Morning check-in' },
              { value: 'week', label: 'The week' },
            ]}
            value={kind}
            onChange={setKind}
            testID="health-coach-kind"
          />
          <Conversation key={`${kind}/${date}`} data={data} kind={kind} date={date} today={today} />
        </>
      )}
    </HealthPage>
  );
}

const nameOf = (note: Pick<CoachNote, 'kind' | 'date'>, today: string) =>
  note.kind === 'week' ? weekRange(note.date) : dayName(note.date, today);

function Conversation(props: { data: HealthData; kind: CoachKind; date: string; today: string }) {
  const { kind, date, today } = props;
  const notes = useCoachNotes().data ?? [];
  const accounts = useAccounts().data;
  const ask = useAskCoach();
  const keep = useKeepCoachAnswer();
  const [answer, setAnswer] = useState('');
  const mine = notes.filter((note) => note.kind === kind);
  const note = mine.find((entry) => entry.date === date);
  const older = mine.filter((entry) => entry.date !== date).slice(0, 10);
  const message = () => chatMessage(kind, coachPrompt(props));

  return (
    <>
      <Card title={nameOf({ kind, date }, today)} testID="health-coach-note">
        {note ? (
          <CoachText text={note.text} />
        ) : (
          <ThemedText type="hint">
            {kind === 'week'
              ? 'The coach reads your workouts, sleep and targets of the week, and says what to keep and what to change.'
              : 'The coach reads last night, yesterday and today’s plan, and says how to train today.'}
          </ThemedText>
        )}
        {accounts?.coach ? (
          <PrimaryButton
            label={ask.isPending ? 'Thinking…' : note ? 'Ask again' : 'Ask the coach'}
            disabled={ask.isPending}
            onPress={() => ask.mutate(props)}
            testID="health-coach-ask"
          />
        ) : null}
        {ask.isError ? (
          <FormError message={serviceMessage(ask.error, 'the coach')} testID="health-coach-error" />
        ) : null}
      </Card>
      {accounts && !accounts.coach ? (
        <Card
          title="Through the Claude app"
          about="Send the question to Claude, copy the answer, and paste it here."
          testID="health-coach-app">
          <PrimaryButton
            label="Send to Claude"
            onPress={() => shareText(message())}
            testID="health-coach-send"
          />
          <Field
            label="Answer"
            value={answer}
            onChangeText={setAnswer}
            multiline
            maxLength={8000}
            placeholder="Paste it here"
            testID="health-coach-answer"
          />
          <TextButton
            label="Keep this answer"
            align="start"
            disabled={answer.trim() === '' || keep.isPending}
            onPress={() => keep.mutate({ kind, date, answer }, { onSuccess: () => setAnswer('') })}
            testID="health-coach-keep"
          />
          <TextButton
            label="Use your own key instead"
            align="start"
            onPress={openConnections}
            testID="health-coach-key"
          />
        </Card>
      ) : null}
      {older.length > 0 ? (
        <View style={styles.older}>
          <ThemedText type="section" role="heading">
            Earlier
          </ThemedText>
          {older.map((entry) => (
            <Card
              key={entry.date}
              title={nameOf(entry, today)}
              testID={`health-coach-${entry.date}`}>
              <CoachText text={entry.text} />
            </Card>
          ))}
        </View>
      ) : null}
      <ThemedText type="footnote">
        The coach sees your workouts, sleep, heart rate and weight, never your name or accounts. It
        is not a doctor.
      </ThemedText>
    </>
  );
}

const styles = StyleSheet.create({ older: { gap: Spacing.three } });
