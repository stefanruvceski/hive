import { useLocalSearchParams } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { GlassButton } from '@/components/ui/glass-button';
import { PrimaryButton } from '@/components/ui/primary-button';
import { TextButton } from '@/components/ui/text-button';
import { useToday } from '@/hooks/use-today';
import { isIsoDate } from '@/utils/iso-date';
import { firstParam } from '@/utils/route-params';

import { ActivityCard } from './components/activity-card';
import { Card } from '../../components/card';
import { HealthPage } from '../../components/health-page';
import { SetsSummary } from '../../components/sets-summary';
import { SleepCard } from '../../components/sleep-card';
import { VerdictLines } from '../../components/verdict-lines';
import { useMark } from '../../data/health-queries';
import { useReps } from '../../data/watch-queries';
import { analyzeDay, type DayResult, verdictFor } from '../../domain/analysis';
import { dayName, mondayOf } from '../../domain/days';
import type { HealthData } from '../../domain/health-data';
import { isStrength } from '../../domain/types';
import type { Verdict } from '../../domain/verdicts';
import { openDone, openPlan, openPocket, openShare } from '../links';
import { useOpenWorkout } from '../use-open-workout';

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
  const day = analyzeDay(data, date, today);
  const intense =
    day.plan?.kind === 'swim-intense' && day.status === 'done' ? day.matched[0] : undefined;
  const reps = useReps(intense?.id ?? null).data ?? null;
  const verdict = verdictFor(data, day, reps);

  return (
    <>
      <PlanOfDay data={data} day={day} verdict={verdict} today={today} />
      {[...day.matched, ...day.extra].map((activity) => (
        <ActivityCard
          key={activity.id}
          activity={activity}
          reps={activity.id === intense?.id ? reps : null}
        />
      ))}
      {day.sessions.map((session, index) => (
        <Card
          key={session.id}
          title={day.sessions.length > 1 ? session.title : 'Sets'}
          testID={`health-day-sets-${index}`}>
          <SetsSummary data={data} session={session} />
          {session.note ? <ThemedText type="hint">{session.note}</ThemedText> : null}
          <TextButton
            label={session.watchSyncedAt ? 'Workout details' : 'Copy sets to the watch'}
            align="start"
            onPress={() => openDone(session.id)}
            testID={`health-day-done-${index}`}
          />
        </Card>
      ))}
      <SleepCard data={data} today={date} hideEmpty details />
    </>
  );
}

type PlanOfDayProps = {
  data: HealthData;
  day: DayResult;
  verdict: Verdict | null;
  today: string;
};

function PlanOfDay({ data, day, verdict, today }: PlanOfDayProps) {
  const mark = useMark();
  const start = useOpenWorkout();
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
      {verdict ? <VerdictLines verdict={verdict} /> : null}
      {!verdict && plan.note ? <ThemedText type="hint">{plan.note}</ThemedText> : null}
      {canLog ? (
        <PrimaryButton
          label={session ? 'Continue workout' : date === today ? 'Start workout' : 'Log the sets'}
          disabled={start.isPending}
          onPress={() =>
            session
              ? start.resume(session.id)
              : start.open({ data, date, kind: plan.kind, title: plan.title })
          }
          testID="health-day-start"
        />
      ) : null}
      {strength && date >= today && status !== 'done' && !session?.finished ? (
        <TextButton
          label="Take it on the e-reader"
          align="start"
          onPress={() => openPocket(date)}
          testID="health-day-pocket"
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
