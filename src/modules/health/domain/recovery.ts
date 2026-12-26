// Readiness for today, lighter weeks, and what tends to come before good nights.
import { addDays, daysBetween } from './days';
import { activitiesOn, between, type HealthData, isLogged, loggedOn } from './health-data';
import { average, formatHours, formatNumber, present, sum } from './numbers';
import { isRest, isRun, isSwim, isWalk, type PlanDay, type Wellness } from './types';

type Field = 'hrv' | 'restingHr' | 'sleepSeconds' | 'steps' | 'sleepScore';

export const hasRecovery = (day: Wellness): boolean =>
  day.hrv !== null || day.sleepSeconds !== null || day.restingHr !== null;

/** The average of the days before `date`; null with fewer than three of them. */
export function baseline(data: HealthData, date: string, field: Field, days = 7): number | null {
  const values = present(
    between(data.wellness, addDays(date, -days), addDays(date, -1)).map((day) => day[field]),
  );
  return values.length < 3 ? null : average(values);
}

export const averageOf = (
  data: HealthData,
  from: string,
  to: string,
  field: Field,
): number | null => average(present(between(data.wellness, from, to).map((day) => day[field])));

export type Readiness = 'good' | 'normal' | 'low';
export type Recovery = {
  day: Wellness;
  hrvBaseline: number | null;
  restingBaseline: number | null;
  readiness: Readiness;
  reason: string;
};

export function recoveryOn(data: HealthData, date: string): Recovery | null {
  const day = data.wellnessOn.get(date);
  if (!day || !hasRecovery(day)) return null;
  const hrvBaseline = baseline(data, date, 'hrv');
  const restingBaseline = baseline(data, date, 'restingHr');
  const drop = day.hrv !== null && hrvBaseline ? 1 - day.hrv / hrvBaseline : null;
  const rise =
    day.restingHr !== null && restingBaseline !== null ? day.restingHr - restingBaseline : null;
  const hours = day.sleepSeconds === null ? null : day.sleepSeconds / 3600;
  const result = (readiness: Readiness, reason: string): Recovery => ({
    day,
    hrvBaseline,
    restingBaseline,
    readiness,
    reason,
  });
  if (drop !== null && drop > 0.12) {
    return result('low', `HRV is ${Math.floor(drop * 100)}% below your usual. Keep today easy.`);
  }
  if (hours !== null && hours < 6) {
    return result('low', `Only ${formatHours(hours * 3600)} of sleep. Keep today easy.`);
  }
  if (rise !== null && rise >= 5) {
    return result(
      'low',
      `Resting HR is ${Math.round(rise)} bpm above your usual. Keep today easy.`,
    );
  }
  if ((drop === null || drop <= 0.05) && (hours === null || hours >= 7)) {
    return result('good', 'Recovered. A good day for the planned workout.');
  }
  return result('normal', 'Normal recovery.');
}

/** For a hard day after a bad night: the next rest day this week to swap with. */
export function restDayToSwap(plan: readonly PlanDay[], weekday: number): PlanDay | null {
  const now = plan.find((day) => day.weekday === weekday);
  if (!now || isRest(now.kind)) return null;
  return (
    plan
      .filter((day) => day.weekday > weekday && isRest(day.kind))
      .sort((a, b) => a.weekday - b.weekday)[0] ?? null
  );
}

// ---------------------------------------------------------------- lighter weeks

const STEADY_WEEKS = 5;

/** Why the week of `monday` should be a lighter one; null when it needn't be. */
export function deloadReason(data: HealthData, monday: string): string | null {
  const last = [...data.deloadWeeks]
    .filter((week) => week < monday)
    .sort()
    .at(-1);
  if (data.deloadWeeks.has(monday)) return null;
  if (last && daysBetween(last, monday) < STEADY_WEEKS * 7) return null;
  const steady = Array.from({ length: STEADY_WEEKS }, (_, index) =>
    addDays(monday, -7 * (index + 1)),
  ).every(
    (week) =>
      (!last || week > last) &&
      between(data.sessions, week, addDays(week, 6)).filter(isLogged).length >= 2,
  );
  if (steady) {
    return 'Five steady weeks of strength behind you. A lighter one now keeps you progressing.';
  }
  const recent = baseline(data, monday, 'hrv');
  const before = baseline(data, addDays(monday, -7), 'hrv', 28);
  if (recent !== null && before !== null && recent < before * 0.92) {
    return `HRV has been ${Math.floor((1 - recent / before) * 100)}% below your usual for a week. Your body could use a lighter one.`;
  }
  return null;
}

// ---------------------------------------------------------------- what helps

export type Insight = { habit: string; text: string; percent: number; good: boolean };

type Habit = { id: string; phrase: string; on: (day: string) => boolean };

function habitsOf(data: HealthData): Habit[] {
  const trained = (day: string) =>
    activitiesOn(data, day).some((a) => !isWalk(a.type)) || loggedOn(data, day).length > 0;
  return [
    {
      id: 'sauna',
      phrase: 'the sauna',
      on: (day) => loggedOn(data, day).some((session) => session.saunaMinutes > 0),
    },
    { id: 'strength', phrase: 'strength days', on: (day) => loggedOn(data, day).length > 0 },
    { id: 'run', phrase: 'a run', on: (day) => activitiesOn(data, day).some((a) => isRun(a.type)) },
    {
      id: 'swim',
      phrase: 'a swim',
      on: (day) => activitiesOn(data, day).some((a) => isSwim(a.type)),
    },
    {
      id: 'hard',
      phrase: 'hard workouts',
      on: (day) =>
        activitiesOn(data, day).some(
          (a) => (a.load ?? 0) >= 80 || (a.details.intensity ?? 0) >= 85,
        ),
    },
    {
      id: 'late',
      phrase: 'training after 18:00',
      on: (day) => activitiesOn(data, day).some((a) => a.time >= '18:00'),
    },
    {
      id: 'long',
      phrase: 'more than 75 minutes of training',
      on: (day) => sum(activitiesOn(data, day).map((a) => a.seconds)) >= 75 * 60,
    },
    { id: 'rest', phrase: 'rest days', on: (day) => !trained(day) },
  ];
}

const measures = [
  { field: 'hrv', higherIsBetter: true },
  { field: 'sleepSeconds', higherIsBetter: true },
  { field: 'restingHr', higherIsBetter: false },
] as const;

const MIN_NIGHTS = 4;

/** Nights after a habit against nights without it, the strongest differences first. */
export function insights(data: HealthData, today: string, days = 120): Insight[] {
  // The watch's recovery goes back further than its workouts: a day before the first known one was
  // not a rest day, it is unknown.
  const first = addDays(data.startedOn ?? today, 1);
  const from = addDays(today, -days);
  const nights = between(data.wellness, first > from ? first : from, today);
  const found: Insight[] = [];
  for (const habit of habitsOf(data)) {
    const after = new Set(
      nights.filter((night) => habit.on(addDays(night.date, -1))).map((night) => night.date),
    );
    for (const { field, higherIsBetter } of measures) {
      const measured = nights.filter((night) => night[field] !== null);
      const withHabit = present(measured.filter((n) => after.has(n.date)).map((n) => n[field]));
      const without = present(measured.filter((n) => !after.has(n.date)).map((n) => n[field]));
      if (withHabit.length < MIN_NIGHTS || without.length < MIN_NIGHTS) continue;
      const a = average(withHabit) ?? 0;
      const b = average(without) ?? 0;
      const percent = b === 0 ? 0 : ((a - b) / b) * 100;
      if (Math.abs(percent) < 3) continue;
      found.push({
        habit: habit.id,
        text: insightText(habit.phrase, field, a, b, percent),
        percent,
        good: percent > 0 === higherIsBetter,
      });
    }
  }
  return found.sort((a, b) => Math.abs(b.percent) - Math.abs(a.percent)).slice(0, 6);
}

function insightText(
  phrase: string,
  field: (typeof measures)[number]['field'],
  a: number,
  b: number,
  percent: number,
): string {
  if (field === 'sleepSeconds') {
    const minutes = Math.round(Math.abs(a - b) / 60);
    return `After ${phrase} you sleep ${minutes} min ${a > b ? 'longer' : 'less'}`;
  }
  if (field === 'hrv') {
    return `After ${phrase} your HRV is ${Math.round(Math.abs(percent))}% ${a > b ? 'higher' : 'lower'}`;
  }
  return `After ${phrase} your resting HR is ${formatNumber(Math.abs(a - b), 1)} bpm ${a > b ? 'higher' : 'lower'}`;
}
