import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { PrimaryButton } from '@/components/ui/primary-button';
import { TextButton } from '@/components/ui/text-button';
import { Layout, Spacing } from '@/constants/theme';
import { countLabel } from '@/utils/plural';

import { Card } from '../../../../components/card';
import { VerdictLines } from '../../../../components/verdict-lines';
import { useMark } from '../../../../data/health-queries';
import { analyzeDay, verdictFor } from '../../../../domain/analysis';
import type { HealthData } from '../../../../domain/health-data';
import { startingExercises } from '../../../../domain/plan';
import { isRest, isStrength } from '../../../../domain/types';
import { inCatalog } from '../../../../exercises/catalog';
import { FigureView } from '../../../../figure/figure-view';
import { openDay, openDone } from '../../../links';
import { useOpenWorkout } from '../../../use-open-workout';

type Props = { data: HealthData; today: string; active: boolean };

/** What today asks for, and the one button that does it. */
export function TodayCard({ data, today, active }: Props) {
  const day = analyzeDay(data, today, today);
  const mark = useMark();
  const start = useOpenWorkout();
  const { plan, session } = day;
  if (!plan) return null;

  if (day.status === 'done') {
    const verdict = verdictFor(data, day);
    // The first finished exercise makes the day count, long before the workout is over: who left it
    // to look at the week must find the way back.
    const going = day.sessions.find((entry) => !entry.finished);
    const waiting = going ? undefined : day.sessions.find((entry) => !entry.watchSyncedAt);
    return (
      <Card
        title={plan.title}
        value={going ? 'Not finished' : 'Done ✓'}
        onPress={() => openDay(today)}
        testID="health-today">
        {going ? (
          <PrimaryButton
            label="Continue workout"
            onPress={() => start.resume(going.id)}
            testID="health-start"
          />
        ) : null}
        {verdict && !going ? <VerdictLines verdict={verdict} /> : null}
        {waiting ? (
          <TextButton
            label="Copy sets to the watch"
            align="start"
            onPress={() => openDone(waiting.id)}
            testID="health-today-copy"
          />
        ) : null}
      </Card>
    );
  }

  const strength = isStrength(plan.kind);
  const ids = session?.exercises.map((exercise) => exercise.exerciseId ?? '') ?? [];
  const exercises = !strength
    ? []
    : ids.length > 0
      ? ids
      : startingExercises(data, today, plan.kind);
  const lead = exercises.find((id) => inCatalog(id));
  const about = [
    strength ? countLabel(exercises.length, 'exercise') : plan.note,
    plan.sauna ? 'then sauna' : '',
  ].filter(Boolean);
  const begin = () =>
    session
      ? start.resume(session.id)
      : start.open({ data, date: today, kind: plan.kind, title: plan.title });

  return (
    <Card
      title={isRest(plan.kind) ? 'Rest day' : `Today at ${plan.time}`}
      value={about.join(', ')}
      testID="health-today">
      {lead ? (
        <FigureView
          exerciseId={lead}
          playing={active}
          label={`${inCatalog(lead)?.name ?? ''}, shown by a 3D figure`}
          style={styles.figure}
          testID="health-today-figure"
        />
      ) : null}
      {isRest(plan.kind) ? (
        <ThemedText type="stateBody">
          {plan.kind === 'walk'
            ? 'An easy walk keeps you moving. Sleep and food do the rest.'
            : 'Sleep, food and water do the work today.'}
        </ThemedText>
      ) : null}
      {strength ? (
        <PrimaryButton
          label={session ? 'Continue workout' : 'Start workout'}
          onPress={begin}
          disabled={start.isPending}
          testID="health-start"
        />
      ) : null}
      <View style={styles.actions}>
        <TextButton
          label={isRest(plan.kind) ? 'Check off' : 'Done without the watch'}
          align="start"
          onPress={() => mark.mutate({ kind: 'done', key: today, on: true })}
          testID="health-check-off"
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  figure: { height: Layout.health.figure.card },
  actions: { flexDirection: 'row', gap: Spacing.three },
});
