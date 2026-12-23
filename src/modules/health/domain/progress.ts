// The longer view: weight trend, this week against the last, challenges, badges and the year.
import { analyzeDay, analyzeWeek, type DayResult, isTraining } from './analysis';
import { addDays, daysBetween, daysOfMonth, mondayOf, monthName, monthOf } from './days';
import { between, type HealthData, isLogged } from './health-data';
import {
  average,
  formatDistance,
  formatDuration,
  formatKg,
  formatMinutes,
  formatNumber,
  formatShort,
  present,
  sum,
} from './numbers';
import { averageOf } from './recovery';
import { allRecords, doneExercises, sessionSets, sessionVolume, volumeOf } from './strength';
import {
  type Activity,
  isRun,
  isStrength,
  isSwim,
  pacePer100,
  pacePerKm,
  type Session,
  type Weight,
} from './types';

// ---------------------------------------------------------------- weight

export type TrendPoint = { date: string; kg: number };

/** The average of the last seven days, at every weigh-in. One pass, for years of weigh-ins. */
export function weightTrend(weights: readonly Weight[], days = 7): TrendPoint[] {
  let first = 0;
  return weights.map(({ date }, index) => {
    const from = addDays(date, 1 - days);
    while ((weights[first]?.date ?? date) < from) first += 1;
    const last = weights.slice(first, index + 1).map((weight) => weight.kg);
    return { date, kg: average(last) ?? 0 };
  });
}

/** Kilograms a week, a line fitted through the last four weeks; null with too few weigh-ins. */
export function weightPerWeek(trend: readonly TrendPoint[], today: string): number | null {
  const recent = between(trend, addDays(today, -27), today);
  const start = recent[0]?.date;
  if (recent.length < 4 || start === undefined) return null;
  const xs = recent.map((point) => daysBetween(start, point.date));
  const middleX = average(xs) ?? 0;
  const middleY = average(recent.map((point) => point.kg)) ?? 0;
  const spread = sum(xs.map((x) => (x - middleX) ** 2));
  if (spread === 0) return null;
  const slope =
    sum(recent.map((point, index) => ((xs[index] ?? 0) - middleX) * (point.kg - middleY))) / spread;
  return slope * 7;
}

/** The day the trend reaches the goal; null when it is not heading there (or in over two years). */
export function goalDate(
  current: number,
  goal: number,
  perWeek: number | null,
  today: string,
): string | null {
  if (perWeek === null || Math.abs(perWeek) < 0.05) return null;
  const weeks = (goal - current) / perWeek;
  return weeks <= 0 || weeks > 104 ? null : addDays(today, Math.floor(weeks * 7));
}

// ---------------------------------------------------------------- this week vs last week

export type Comparison = {
  title: string;
  metrics: { label: string; now: string; before: string; change: string; better: boolean | null }[];
};

type Metric = {
  label: string;
  value: (day: DayResult) => number | null;
  text: (value: number) => string;
  /** Differences under this are "same". */
  least: number;
  /** Null when neither way is better. */
  higherIsBetter: boolean | null;
};

const watch = (value: (activity: Activity) => number | null) => (day: DayResult) =>
  day.matched[0] ? value(day.matched[0]) : null;
const phone = (value: (session: Session) => number) => (day: DayResult) =>
  day.sessions.length > 0 ? sum(day.sessions.map(value)) : null;
const bpm = (value: number) => `${Math.round(value)} bpm`;

function metricsFor(day: DayResult): Metric[] {
  const kind = day.plan?.kind;
  if (kind && isStrength(kind)) {
    return [
      {
        label: 'Lifted',
        value: phone(sessionVolume),
        text: formatKg,
        least: 1,
        higherIsBetter: true,
      },
      { label: 'Sets', value: phone(sessionSets), text: String, least: 1, higherIsBetter: null },
      {
        label: 'Time',
        value: watch((a) => a.seconds),
        text: formatMinutes,
        least: 60,
        higherIsBetter: null,
      },
    ];
  }
  const swim = kind === 'swim-easy' || kind === 'swim-intense';
  return [
    {
      label: 'Distance',
      value: watch((a) => a.meters),
      text: formatDistance,
      least: swim ? 25 : 50,
      higherIsBetter: true,
    },
    {
      label: swim ? 'Pace /100 m' : 'Pace /km',
      value: watch(swim ? pacePer100 : pacePerKm),
      text: formatDuration,
      least: 1,
      higherIsBetter: false,
    },
    kind === 'swim-intense'
      ? { label: 'Max HR', value: watch((a) => a.maxHr), text: bpm, least: 1, higherIsBetter: null }
      : {
          label: 'Avg HR',
          value: watch((a) => a.averageHr),
          text: bpm,
          least: 1,
          higherIsBetter: false,
        },
  ];
}

/** Each kind of workout done both this week and last week, number by number. */
export function compareWeeks(data: HealthData, monday: string, today: string): Comparison[] {
  const done = (week: string) =>
    analyzeWeek(data, week, today).days.filter((day) => isTraining(day) && day.status === 'done');
  const before = done(addDays(monday, -7));
  return done(monday).flatMap((day) => {
    const last = before.find((other) => other.plan?.kind === day.plan?.kind);
    if (!last) return [];
    const metrics = metricsFor(day).flatMap(({ label, value, text, least, higherIsBetter }) => {
      const a = value(day);
      const b = value(last);
      if (a === null || b === null) return [];
      const same = Math.abs(a - b) < least;
      return {
        label,
        now: text(a),
        before: text(b),
        change: same ? 'same' : `${a > b ? '+' : '−'}${text(Math.abs(a - b))}`,
        better: same || higherIsBetter === null ? null : a > b === higherIsBetter,
      };
    });
    return metrics.length > 0 ? [{ title: day.plan?.title ?? '', metrics }] : [];
  });
}

// ---------------------------------------------------------------- challenges and badges

export type Challenge = {
  id: string;
  title: string;
  current: number;
  target: number;
  unit: string;
  done: boolean;
};

const kmOf = (activities: readonly Activity[], is: (type: string) => boolean) =>
  sum(activities.filter((activity) => is(activity.type)).map((activity) => activity.meters)) / 1000;

export function challenges(data: HealthData, today: string): Challenge[] {
  const month = monthOf(today);
  const days = daysOfMonth(month);
  const training = days.map((day) => analyzeDay(data, day, today)).filter(isTraining);
  const from = days[0] ?? today;
  const to = days.at(-1) ?? today;
  const activities = between(data.activities, from, to);
  const sessions = between(data.sessions, from, to).filter(isLogged);
  const challenge = (id: string, title: string, current: number, target: number, unit: string) => ({
    id,
    title,
    current,
    target,
    unit,
    done: current > 0 && current >= target,
  });
  return [
    challenge(
      'plan',
      'Every planned workout',
      training.filter((day) => day.status === 'done').length,
      Math.max(1, training.length),
      'workouts',
    ),
    challenge('swim', 'Swim 20 km', kmOf(activities, isSwim), 20, 'km'),
    challenge('run', 'Run 15 km', kmOf(activities, isRun), 15, 'km'),
    challenge('strength', '12 strength workouts', sessions.length, 12, 'workouts'),
    challenge(
      'sauna',
      '4 hours of sauna',
      sum(sessions.map((session) => session.saunaMinutes)) / 60,
      4,
      'h',
    ),
  ];
}

export type Badge = {
  id: string;
  emoji: string;
  title: string;
  about: string;
  /** Null = not earned yet. */
  earnedOn: string | null;
};

const isPerfect = (data: HealthData, monday: string, today: string) => {
  const { planned, done } = analyzeWeek(data, monday, today).summary;
  return planned > 0 && done >= planned;
};

/** Sundays on which a run of `length` perfect weeks was completed for the first time. */
function streaks(data: HealthData, today: string, lengths: readonly number[]) {
  const earned = new Map<number, string>();
  const thisMonday = mondayOf(today);
  let run = 0;
  // From the first week on: a badge once earned is never lost.
  for (
    let monday = mondayOf(data.startedOn ?? today);
    monday < thisMonday;
    monday = addDays(monday, 7)
  ) {
    run = isPerfect(data, monday, today) ? run + 1 : 0;
    if (lengths.includes(run) && !earned.has(run)) earned.set(run, addDays(monday, 6));
  }
  return earned;
}

const earlier = (a: string, b: string) => (a < b ? a : b);

export function badges(data: HealthData, today: string): Badge[] {
  const sessions = data.sessions.filter(isLogged);
  const weeks = new Map<string, { kg: number; sauna: number }>();
  for (const session of sessions) {
    const monday = mondayOf(session.date);
    const week = weeks.get(monday) ?? { kg: 0, sauna: 0 };
    weeks.set(monday, {
      kg: week.kg + sessionVolume(session),
      sauna: week.sauna + session.saunaMinutes,
    });
  }
  const weekWith = (test: (week: { kg: number; sauna: number }) => boolean, nth = 0) => {
    const monday = [...weeks].filter(([, week]) => test(week))[nth]?.[0];
    return monday === undefined ? null : earlier(addDays(monday, 6), today);
  };
  const perfect = streaks(data, today, [4, 8, 12]);
  const saunaTarget = data.prefs.goals.find((goal) => goal.kind === 'sauna')?.amount ?? 57;
  const firstActivity = (test: (activity: Activity) => boolean, nth = 0) =>
    data.activities.filter(test)[nth]?.date ?? null;
  const badge = (
    id: string,
    emoji: string,
    title: string,
    about: string,
    earnedOn: string | null | undefined,
  ): Badge => ({ id, emoji, title, about, earnedOn: earnedOn ?? null });
  return [
    badge('first', '🌱', 'First step', 'Log your first strength workout', sessions[0]?.date),
    badge('sessions-25', '🥉', '25 workouts', 'Log 25 strength workouts', sessions[24]?.date),
    badge('sessions-50', '🥈', '50 workouts', 'Log 50 strength workouts', sessions[49]?.date),
    badge('sessions-100', '🥇', '100 workouts', 'Log 100 strength workouts', sessions[99]?.date),
    badge(
      'streak-4',
      '🔥',
      '4 perfect weeks',
      'Every planned workout, 4 weeks in a row',
      perfect.get(4),
    ),
    badge(
      'streak-8',
      '🔥',
      '8 perfect weeks',
      'Every planned workout, 8 weeks in a row',
      perfect.get(8),
    ),
    badge(
      'streak-12',
      '👑',
      '12 perfect weeks',
      'Every planned workout, 12 weeks in a row',
      perfect.get(12),
    ),
    badge(
      'volume-10',
      '💪',
      '10 tons',
      `Lift ${formatNumber(10_000)} kg in a week`,
      weekWith((w) => w.kg >= 10_000),
    ),
    badge(
      'volume-20',
      '🦍',
      '20 tons',
      `Lift ${formatNumber(20_000)} kg in a week`,
      weekWith((w) => w.kg >= 20_000),
    ),
    badge(
      'records-10',
      '🏆',
      '10 records',
      'Set 10 personal records',
      allRecords(sessions)[9]?.date,
    ),
    badge(
      'swim-3',
      '🌊',
      '3 km swim',
      'Swim 3 km in one go',
      firstActivity((a) => isSwim(a.type) && a.meters >= 3000),
    ),
    badge(
      'run-10',
      '🎽',
      '10 km run',
      'Run 10 km in one go',
      firstActivity((a) => isRun(a.type) && a.meters >= 10_000),
    ),
    badge(
      'early-10',
      '🌅',
      'Early bird',
      'Start 10 workouts before 07:00',
      firstActivity((a) => a.time !== '' && a.time < '07:00', 9),
    ),
    badge(
      'sauna-4',
      '♨️',
      'Sauna regular',
      'Reach the weekly sauna target 4 times',
      weekWith((w) => w.sauna >= saunaTarget, 3),
    ),
  ];
}

// ---------------------------------------------------------------- the year

export type YearStats = {
  year: number;
  done: number;
  planned: number;
  activeDays: number;
  hours: number;
  runKm: number;
  swimKm: number;
  longestRunKm: number;
  bestRunPace: number | null;
  bestSwimPace: number | null;
  liftedKg: number;
  strengthWorkouts: number;
  records: number;
  topExercise: string | null;
  saunaHours: number;
  bestMonth: { name: string; done: number } | null;
  longestStreak: number;
  hrv: number | null;
  sleepSeconds: number | null;
};

const smallest = (values: readonly number[]) => (values.length === 0 ? null : Math.min(...values));

/** The key with the highest total. */
function leader(totals: ReadonlyMap<string, number>): [string, number] | null {
  return [...totals].sort((a, b) => b[1] - a[1])[0] ?? null;
}

const addTo = (totals: Map<string, number>, key: string, value: number) =>
  totals.set(key, (totals.get(key) ?? 0) + value);

export function yearStats(data: HealthData, year: number, today: string): YearStats {
  const from = `${year}-01-01`;
  const to = earlier(`${year}-12-31`, today);
  let active = 0;
  let planned = 0;
  let done = 0;
  const months = new Map<string, number>();
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const day = analyzeDay(data, date, today);
    if (day.matched.length + day.extra.length > 0 || day.sessions.length > 0) {
      active += 1;
    }
    if (!isTraining(day)) continue;
    planned += 1;
    if (day.status !== 'done') continue;
    done += 1;
    addTo(months, monthOf(date), 1);
  }
  let streak = 0;
  let longestStreak = 0;
  for (let monday = mondayOf(from); addDays(monday, 6) <= to; monday = addDays(monday, 7)) {
    streak = isPerfect(data, monday, today) ? streak + 1 : 0;
    longestStreak = Math.max(longestStreak, streak);
  }
  const activities = between(data.activities, from, to);
  const runs = activities.filter((activity) => isRun(activity.type));
  const swims = activities.filter((activity) => isSwim(activity.type));
  const sessions = between(data.sessions, from, to).filter(isLogged);
  const exercises = new Map<string, number>();
  for (const exercise of sessions.flatMap(doneExercises)) {
    addTo(exercises, exercise.name, volumeOf(exercise));
  }
  const best = leader(months);
  return {
    year,
    done,
    planned,
    activeDays: active,
    hours: sum(activities.map((activity) => activity.seconds)) / 3600,
    runKm: kmOf(runs, isRun),
    swimKm: kmOf(swims, isSwim),
    longestRunKm: Math.max(0, ...runs.map((run) => run.meters)) / 1000,
    bestRunPace: smallest(present(runs.filter((run) => run.meters >= 3000).map(pacePerKm))),
    bestSwimPace: smallest(present(swims.filter((swim) => swim.meters >= 1000).map(pacePer100))),
    liftedKg: sum(sessions.map(sessionVolume)),
    strengthWorkouts: sessions.length,
    records: allRecords(data.sessions).filter((r) => r.date >= from && r.date <= to).length,
    topExercise: leader(exercises)?.[0] ?? null,
    saunaHours: sum(sessions.map((session) => session.saunaMinutes)) / 60,
    bestMonth: best ? { name: monthName(best[0]), done: best[1] } : null,
    longestStreak,
    hrv: averageOf(data, from, to, 'hrv'),
    sleepSeconds: averageOf(data, from, to, 'sleepSeconds'),
  };
}

/** The year as a few sentences, for sharing. */
export function yearText(stats: YearStats): string {
  return [
    `My ${stats.year}: ${stats.done} planned workouts, ${stats.activeDays} active days, ${formatNumber(stats.hours)} hours of training.`,
    stats.runKm > 0 ? `Ran ${formatShort(stats.runKm)} km.` : '',
    stats.swimKm > 0 ? `Swam ${formatShort(stats.swimKm)} km.` : '',
    stats.liftedKg > 0 ? `Lifted ${formatNumber(stats.liftedKg)} kg.` : '',
    stats.records > 0 ? `${stats.records} personal records.` : '',
  ]
    .filter(Boolean)
    .join(' ');
}
