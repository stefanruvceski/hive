// Daily rings and weekly targets.
import { analyzeDay, analyzeWeek } from './analysis';
import { addDays, weekOf } from './days';
import { activitiesOn, between, type HealthData, isLogged, loggedOn, planFor } from './health-data';
import { average, formatNumber, formatShort, present, sum } from './numbers';
import { type Goal, type GoalKind, goalKinds, type Ring, type RingKind, ringKinds } from './prefs';
import { sessionVolume } from './strength';
import {
  type Activity,
  intenseSeconds,
  type IntensityDay,
  isRest,
  isRun,
  isSwim,
  isWalk,
  zoneSeconds,
} from './types';

export type Progress<K extends string> = {
  kind: K;
  title: string;
  current: number;
  target: number;
  /** 0…1 and more. */
  share: number;
  reached: boolean;
  /** "6.412 / 8.000 steps" */
  label: string;
};

/** Fewer spare minutes than this are the end of a workout, not a walk. */
const MIN_OUTSIDE = 10;

/** Garmin's intensity minutes that no workout accounts for: brisk walks count as training time. */
export function minutesOutside(day: IntensityDay | undefined): number {
  const spare = day ? day.moderate + day.vigorous - day.inWorkouts : 0;
  return spare >= MIN_OUTSIDE ? spare : 0;
}

const minutesOf = (seconds: readonly number[]) => sum(seconds) / 60;
const kmOf = (activities: readonly Activity[], is: (type: string) => boolean) =>
  sum(activities.filter((a) => is(a.type)).map((a) => a.meters)) / 1000;

const amountText = (value: number, unit: string): string =>
  unit === 'km' || unit === 'h' ? formatShort(value) : formatNumber(value);

function progress<K extends string>(
  kind: K,
  measure: { title: string; unit: string },
  current: number,
  target: number,
): Progress<K> {
  return {
    kind,
    title: measure.title,
    current,
    target,
    share: target > 0 ? current / target : 0,
    reached: target > 0 && current >= target,
    label: `${amountText(current, measure.unit)} / ${amountText(target, measure.unit)} ${measure.unit}`,
  };
}

function ringValue(data: HealthData, kind: RingKind, date: string, today: string): number {
  const activities = activitiesOn(data, date);
  const sessions = loggedOn(data, date);
  const wellness = data.wellnessOn.get(date);
  switch (kind) {
    case 'steps':
      return wellness?.steps ?? 0;
    case 'minutes':
      return (
        minutesOf(activities.map((a) => a.seconds)) + minutesOutside(data.intensityOn.get(date))
      );
    case 'calories':
      return sum(activities.map((a) => a.details.calories ?? 0));
    case 'plan':
      return analyzeDay(data, date, today).status === 'done' ? 1 : 0;
    case 'zone2':
      return minutesOf(activities.map((a) => zoneSeconds(a, 2)));
    case 'intense':
      return minutesOf(activities.map(intenseSeconds));
    case 'lifted':
      return sum(sessions.map(sessionVolume));
    case 'swim':
      return kmOf(activities, isSwim);
    case 'run':
      return kmOf(activities, isRun);
    case 'sleep':
      return (wellness?.sleepSeconds ?? 0) / 3600;
    case 'sauna':
      return sum(sessions.map((session) => session.saunaMinutes));
    case 'weigh-in':
      return data.weights.some((weight) => weight.date === date) ? 1 : 0;
  }
}

/** The day's rings. On a rest day the plan has nothing to ask, so its ring is closed. */
export function ringsOn(
  data: HealthData,
  date: string,
  today: string,
  rings: readonly Ring[] = data.prefs.rings,
): Progress<RingKind>[] {
  return rings.map(({ kind, amount }) => {
    const plan = kind === 'plan' ? planFor(data, date) : null;
    if (kind === 'plan' && (!plan || isRest(plan.kind))) {
      return { ...progress(kind, ringKinds[kind], 1, 1), label: 'Rest day' };
    }
    const target = kind === 'plan' ? 1 : amount;
    return progress(kind, ringKinds[kind], ringValue(data, kind, date, today), target);
  });
}

export const allClosed = (rings: readonly Progress<RingKind>[]): boolean =>
  rings.length > 0 && rings.every((ring) => ring.reached);

function goalValue(data: HealthData, kind: GoalKind, monday: string, today: string): number {
  const sunday = addDays(monday, 6);
  const activities = between(data.activities, monday, sunday);
  const sessions = between(data.sessions, monday, sunday).filter(isLogged);
  const wellness = between(data.wellness, monday, sunday);
  const trainedOn = (day: string) =>
    activitiesOn(data, day).some((a) => !isWalk(a.type)) || loggedOn(data, day).length > 0;
  switch (kind) {
    case 'plan':
      return analyzeWeek(data, monday, today).summary.done;
    case 'workouts':
      return weekOf(monday).filter(trainedOn).length;
    case 'minutes':
      return minutesOf(activities.map((a) => a.seconds));
    case 'zone2':
      return minutesOf(activities.map((a) => zoneSeconds(a, 2)));
    case 'intense':
      return minutesOf(activities.map(intenseSeconds));
    case 'strength':
      return sessions.length;
    case 'lifted':
      return sum(sessions.map(sessionVolume));
    case 'swim':
      return kmOf(activities, isSwim);
    case 'run':
      return kmOf(activities, isRun);
    case 'sauna':
      return sum(sessions.map((session) => session.saunaMinutes));
    case 'sleep':
      return (average(present(wellness.map((day) => day.sleepSeconds))) ?? 0) / 3600;
    case 'steps':
      return average(present(wellness.map((day) => day.steps))) ?? 0;
    case 'weigh-ins':
      return between(data.weights, monday, sunday).length;
    case 'early':
      return activities.filter((a) => a.time !== '' && a.time < '07:00').length;
    case 'rest':
      return weekOf(monday).filter((day) => day <= today && !trainedOn(day)).length;
  }
}

export function goalsOf(
  data: HealthData,
  monday: string,
  today: string,
  goals: readonly Goal[] = data.prefs.goals,
): Progress<GoalKind>[] {
  return goals.map(({ kind, amount }) =>
    progress(
      kind,
      goalKinds[kind],
      goalValue(data, kind, monday, today),
      kind === 'plan' ? analyzeWeek(data, monday, today).summary.planned : amount,
    ),
  );
}
