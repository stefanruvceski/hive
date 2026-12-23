import { useLocalSearchParams } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { GlassButton } from '@/components/ui/glass-button';
import { PrimaryButton } from '@/components/ui/primary-button';
import { TextButton } from '@/components/ui/text-button';
import { useToday } from '@/hooks/use-today';
import { isIsoDate } from '@/utils/iso-date';
import { firstParam } from '@/utils/route-params';

import { ActivityCard } from './activity-card';
import { Card } from '../../components/card';
import { HealthPage } from '../../components/health-page';
import { SetsSummary } from '../../components/sets-summary';
import { SleepCard } from '../../components/sleep-card';
import { VerdictLines } from '../../components/verdict-lines';
import { useMark } from '../../data/health-queries';
import { useStartWorkout } from '../../data/session-queries';
import { useReps } from '../../data/watch-queries';
import { type DayResult, dayWith } from '../../domain/analysis';
import { dayName, mondayOf } from '../../domain/days';
import type { HealthData } from '../../domain/health-data';
import { isLogged } from '../../domain/health-data';
import { isStrength } from '../../domain/types';
import { openDone, openPlan, openShare, openWorkout } from '../links';

/** One day: the plan, what the watch and the phone recorded, how it went, and the night before. */
export function DayScreen() {
  const today = useToday();
  const asked = firstParam(useLocalSearchParams().date) ?? today;
  const date = isIsoDate(asked) ? asked : today;
  return (
    <HealthPage
      id="health-day"
      title={dayName(date, today)}
      trailing={
        date <= today ? (
          <GlassButton
            icon={{ ios: 'square.and.arrow.up', android: 'ios_share', web: 'ios_share' }}
            label="Share this day"
            onPress={() => openShare(date)}
            testID="health-day-share"
          />
        ) : undefined
      }>
      {(data) => <Day data={data} date={date} today={today} />}
    </HealthPage>
  );
}

function Day({ data, date, today }: { data: HealthData; date: string; today: string }) {
  const plain = dayWith(data, date, today, null);
  const intense =
    plain.plan?.kind === 'swim-intense' && plain.status === 'done' ? plain.matched[0] : undefined;
  const reps = useReps(intense?.id ?? null);
  const day = reps.data ? dayWith(data, date, today, reps.data) : plain;

  return (
    <>
      <PlanOfDay data={data} day={day} today={today} />
      {[...day.matched, ...day.extra].map((activity) => (
        <ActivityCard
          key={activity.id}
          activity={activity}
          reps={activity.id === intense?.id ? (reps.data ?? null) : null}
        />
      ))}
      {day.session && isLogged(day.session) ? (
        <Card title="Sets" testID="health-day-sets">
          <SetsSummary data={data} session={day.session} />
          {day.session.note ? <ThemedText type="hint">{day.session.note}</ThemedText> : null}
          <TextButton
            label={day.session.watchSyncedAt ? 'Workout details' : 'Copy sets to the watch'}
            align="start"
            onPress={() => day.session && openDone(day.session.id)}
            testID="health-day-done"
          />
        </Card>
      ) : null}
      <SleepCard data={data} today={date} hideEmpty details />
    </>
  );
}

function PlanOfDay({ data, day, today }: { data: HealthData; day: DayResult; today: string }) {
  const mark = useMark();
  const start = useStartWorkout();
  const { plan, session, date, status } = day;
  if (!plan) return null;
  const strength = isStrength(plan.kind);
  const canLog = strength && date <= today && !(session && session.finished);
  const setDone = (on: boolean) => mark.mutate({ kind: 'done', key: date, on });
  return (
    <Card
      title={plan.title}
      value={status === 'done' ? 'Done ✓' : status === 'missed' ? 'Missed' : plan.time}
      testID="health-day-plan">
      {day.verdict ? <VerdictLines verdict={day.verdict} /> : null}
      {!day.verdict && plan.note ? <ThemedText type="hint">{plan.note}</ThemedText> : null}
      {canLog ? (
        <PrimaryButton
          label={session ? 'Continue workout' : date === today ? 'Start workout' : 'Log the sets'}
          disabled={start.isPending}
          onPress={() =>
            session
              ? openWorkout(session.id)
              : start.mutate(
                  { data, date, kind: plan.kind, title: plan.title },
                  { onSuccess: openWorkout },
                )
          }
          testID="health-day-start"
        />
      ) : null}
      {date <= today && (status !== 'done' || day.byHand) ? (
        <TextButton
          label={day.byHand ? 'Not done after all' : 'Check off'}
          align="start"
          onPress={() => setDone(!day.byHand)}
          testID="health-day-check"
        />
      ) : null}
      {date > today ? (
        <TextButton
          label="Change the plan"
          align="start"
          onPress={() => openPlan(mondayOf(date))}
          testID="health-day-edit"
        />
      ) : null}
    </Card>
  );
}
