// What happened on a day and in a week, against the plan.
import { addDays, dayShort, mondayOf, weekOf } from './days';
import { activitiesOn, between, type HealthData, isLogged, planFor } from './health-data';
import {
  average,
  formatDistance,
  formatDuration,
  formatKg,
  formatMinutes,
  formatSigned,
  sum,
} from './numbers';
import { reviewSession } from './strength';
import {
  type Activity,
  type DayKind,
  type Interval,
  isRest,
  isRun,
  isStrength,
  isStrengthType,
  isSwim,
  matchesKind,
  pacePer100,
  pacePerKm,
  type PlanDay,
  type Session,
} from './types';
import { easySwimVerdict, intenseSwimVerdict, runVerdict, type Verdict } from './verdicts';

/** `open` = today, not done yet. */
export type DayStatus = 'done' | 'missed' | 'open' | 'upcoming' | 'rest';

export type DayResult = {
  date: string;
  plan: PlanDay | null;
  /** Workouts of the planned kind, and the others. */
  matched: readonly Activity[];
  extra: readonly Activity[];
  session: Session | null;
  status: DayStatus;
  verdict: Verdict | null;
  /** Checked off by hand, with nothing recorded behind it. */
  byHand: boolean;
  /** From before Health was in use: the plan did not count yet. */
  before: boolean;
};

/** A day the plan asked something of. */
export const isTraining = (day: DayResult): boolean =>
  day.plan !== null && !isRest(day.plan.kind) && !day.before;

// A day is asked about many times while a screen is put together (rings, targets, badges, year).
const cache = new WeakMap<HealthData, Map<string, DayResult>>();

export function analyzeDay(data: HealthData, date: string, today: string): DayResult {
  let days = cache.get(data);
  if (!days) cache.set(data, (days = new Map()));
  const key = `${date}/${today}`;
  const known = days.get(key);
  if (known) return known;
  const result = dayWith(data, date, today, null);
  days.set(key, result);
  return result;
}

/** With the reps of an intense swim, which are fetched only for an opened day. */
export function dayWith(
  data: HealthData,
  date: string,
  today: string,
  intervals: readonly Interval[] | null,
): DayResult {
  const plan = planFor(data, date);
  const kind: DayKind = plan?.kind ?? 'rest';
  const activities = activitiesOn(data, date);
  const matched = activities.filter((activity) => matchesKind(kind, activity.type));
  const extra = activities.filter((activity) => !matched.includes(activity));
  const session = data.sessionsOn.get(date)?.at(-1) ?? null;
  const recorded =
    matched.length > 0 || (isStrength(kind) && session !== null && isLogged(session));
  const byHand = !recorded && plan !== null && data.doneByHand.has(date);
  const before = date < (data.startedOn ?? today);
  const status = before ? 'rest' : statusOf(date, today, kind, recorded || byHand);
  const base = { date, plan, matched, extra, session, status, byHand, before };
  return { ...base, verdict: verdictOf(data, base, intervals) };
}

function statusOf(date: string, today: string, kind: DayKind, done: boolean): DayStatus {
  if (date > today) return 'upcoming';
  if (done) return 'done';
  if (date === today) return 'open';
  return isRest(kind) ? 'rest' : 'missed';
}

function verdictOf(
  data: HealthData,
  day: Omit<DayResult, 'verdict'>,
  intervals: readonly Interval[] | null,
): Verdict | null {
  if (!day.plan || day.before || day.status === 'upcoming') return null;
  const { kind } = day.plan;
  if (day.byHand) return byHandVerdict(kind);
  if (isRest(kind)) return restVerdict(day);
  if (day.status !== 'done') return null;
  const [first] = day.matched;
  if (isStrength(kind)) return strengthVerdict(data, day.session, first);
  if (!first) return null;
  if (kind === 'swim-easy') return easySwimVerdict(first, data.prefs.targets);
  if (kind === 'run') return runVerdict(first, data.prefs.targets);
  return intenseSwimVerdict(first, intervals);
}

function byHandVerdict(kind: DayKind): Verdict {
  if (isStrength(kind)) {
    return {
      level: 'good',
      headline: 'Done, checked off by you',
      lines: [],
      tip: 'Log the sets and Health tells you when to go heavier.',
    };
  }
  if (kind === 'walk') return { level: 'good', headline: 'Walk done', lines: [] };
  if (kind === 'rest') return { level: 'good', headline: 'Rested', lines: [] };
  return {
    level: 'good',
    headline: 'Done, checked off by you',
    lines: ['Nothing from the watch, so there is nothing to compare.'],
  };
}

function strengthVerdict(
  data: HealthData,
  session: Session | null,
  watch: Activity | undefined,
): Verdict {
  if (session && isLogged(session)) {
    return {
      level: 'good',
      headline: 'Done',
      lines: reviewSession(data.sessions, session, watch ?? null),
    };
  }
  const heart = watch?.averageHr ? `, avg HR ${Math.round(watch.averageHr)}` : '';
  return {
    level: 'ok',
    headline: 'On the watch, sets not logged',
    lines: watch ? [`Watch: ${formatMinutes(watch.seconds)}${heart}`] : [],
    tip: 'Log the sets and Health tells you when to go heavier.',
  };
}

function restVerdict(day: Omit<DayResult, 'verdict'>): Verdict | null {
  const hard = day.extra.filter(({ type }) => isRun(type) || isSwim(type) || isStrengthType(type));
  if (hard.length > 0) {
    return {
      level: 'warn',
      headline: 'A rest day, but you trained',
      lines: hard.map((activity) => `${activity.name} · ${formatMinutes(activity.seconds)}`),
      tip: 'Rest is part of the plan: it is when your body gets stronger.',
    };
  }
  if (day.matched.length > 0) {
    return {
      level: 'good',
      headline: `Walked ${formatDistance(sum(day.matched.map((walk) => walk.meters)))}`,
      lines: day.matched.map((walk) => formatDuration(walk.seconds)),
    };
  }
  return day.status === 'open' ? null : { level: 'ok', headline: 'Rested', lines: [] };
}

// ---------------------------------------------------------------- the week

export type WeekSummary = {
  planned: number;
  done: number;
  minutes: number;
  swimMeters: number;
  runMeters: number;
  saunas: number;
  saunasPlanned: number;
  bullets: string[];
};

export type WeekResult = { monday: string; days: DayResult[]; summary: WeekSummary };

const weekCache = new WeakMap<HealthData, Map<string, WeekResult>>();

export function analyzeWeek(data: HealthData, monday: string, today: string): WeekResult {
  let weeks = weekCache.get(data);
  if (!weeks) weekCache.set(data, (weeks = new Map()));
  const key = `${monday}/${today}`;
  const known = weeks.get(key);
  if (known) return known;
  const days = weekOf(monday).map((date) => analyzeDay(data, date, today));
  const result = { monday, days, summary: summarize(data, days, today) };
  weeks.set(key, result);
  return result;
}

/** The first workout of the kind that was planned and done. */
export const firstOf = (days: readonly DayResult[], kind: DayKind): Activity | null =>
  days.find((day) => day.plan?.kind === kind && day.matched.length > 0)?.matched[0] ?? null;

function summarize(data: HealthData, days: readonly DayResult[], today: string): WeekSummary {
  const training = days.filter(isTraining);
  const activities = days.flatMap((day) => [...day.matched, ...day.extra]);
  const saunas = days.filter((day) => (day.session?.saunaMinutes ?? 0) > 0).length;
  const base = {
    planned: training.length,
    done: training.filter((day) => day.status === 'done').length,
    minutes: Math.round(sum(activities.map((activity) => activity.seconds)) / 60),
    swimMeters: sum(activities.filter((a) => isSwim(a.type)).map((a) => a.meters)),
    runMeters: sum(activities.filter((a) => isRun(a.type)).map((a) => a.meters)),
    saunas,
    saunasPlanned: days.filter((day) => day.plan?.sauna).length,
  };
  return { ...base, bullets: weekBullets(data, days, base, today) };
}

function weekBullets(
  data: HealthData,
  days: readonly DayResult[],
  summary: Omit<WeekSummary, 'bullets'>,
  today: string,
): string[] {
  const monday = days[0]?.date ?? '';
  if (monday > today) return [];
  const bullets: string[] = [];
  const missed = days.filter((day) => day.status === 'missed');
  if (summary.done > 0 || missed.length > 0) {
    const names = missed.map((day) => dayShort(day.date)).join(', ');
    bullets.push(
      `${summary.done} of ${summary.planned} workouts done${names ? `, missed ${names}` : ''}`,
    );
  }
  const before = weekOf(addDays(monday, -7)).map((date) => analyzeDay(data, date, today));
  const swimPace = paceBullet('Easy swim', '/100 m', pacePer100, 'swim-easy', days, before);
  if (swimPace) bullets.push(swimPace);
  const run = firstOf(days, 'run');
  const runPace = paceBullet('Run', '/km', pacePerKm, 'run', days, before);
  if (runPace) bullets.push(runPace);
  if (run?.averageHr) {
    const { runHrLow, runHrHigh } = data.prefs.targets;
    bullets.push(`Run HR ${Math.round(run.averageHr)}, target ${runHrLow}–${runHrHigh}`);
  }
  const intense = firstOf(days, 'swim-intense');
  if (intense?.maxHr) bullets.push(`Intense swim, max HR ${Math.round(intense.maxHr)}`);
  if (summary.saunasPlanned > 0) {
    bullets.push(`Sauna ${summary.saunas} of ${summary.saunasPlanned}`);
  }
  const weight = averageWeight(data, monday, addDays(monday, 6));
  const weightBefore = averageWeight(data, addDays(monday, -7), addDays(monday, -1));
  if (weight !== null) {
    const change = weightBefore === null ? '' : `, ${formatSigned(weight - weightBefore, 'kg')}`;
    bullets.push(`Weight ${formatKg(weight)} on average${change}`);
  }
  for (const day of days) {
    if (day.verdict?.level === 'warn')
      bullets.push(`${dayShort(day.date)}: ${day.verdict.headline}`);
  }
  return bullets;
}

function paceBullet(
  name: string,
  unit: string,
  paceOf: (activity: Activity) => number | null,
  kind: DayKind,
  days: readonly DayResult[],
  before: readonly DayResult[],
): string | null {
  const now = firstOf(days, kind);
  const pace = now ? paceOf(now) : null;
  if (pace === null) return null;
  const last = firstOf(before, kind);
  const lastPace = last ? paceOf(last) : null;
  const difference = lastPace === null ? 0 : Math.round(lastPace - pace);
  const change =
    difference === 0 ? '' : `, ${Math.abs(difference)} s ${difference > 0 ? 'faster' : 'slower'}`;
  return `${name} ${formatDuration(pace)}${unit}${change}`;
}

export const averageWeight = (data: HealthData, from: string, to: string): number | null =>
  average(between(data.weights, from, to).map((weight) => weight.kg));

// ---------------------------------------------------------------- week by week

export type WeekPoint = {
  monday: string;
  easySwimPace: number | null;
  intenseMaxHr: number | null;
  runPace: number | null;
  runHr: number | null;
  /** Percent of the planned workouts done. */
  compliance: number | null;
  minutes: number;
};

export function weeklyTrends(data: HealthData, today: string, weeks = 12): WeekPoint[] {
  const thisMonday = mondayOf(today);
  return Array.from({ length: weeks }, (_, index) => {
    const monday = addDays(thisMonday, (index - weeks + 1) * 7);
    const { days, summary } = analyzeWeek(data, monday, today);
    const swim = firstOf(days, 'swim-easy');
    const run = firstOf(days, 'run');
    const past = days.filter(
      (day) => isTraining(day) && (day.status === 'done' || day.status === 'missed'),
    );
    const done = past.filter((day) => day.status === 'done').length;
    return {
      monday,
      easySwimPace: swim ? pacePer100(swim) : null,
      intenseMaxHr: firstOf(days, 'swim-intense')?.maxHr ?? null,
      runPace: run ? pacePerKm(run) : null,
      runHr: run?.averageHr ?? null,
      compliance: past.length === 0 ? null : Math.round((done / past.length) * 100),
      minutes: summary.minutes,
    };
  });
}
