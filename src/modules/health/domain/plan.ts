// The week's plan and what a strength day starts with.
import { mondayOf } from './days';
import { type HealthData, isLogged, ordinarySessions } from './health-data';
import {
  deloadKg,
  hintFor,
  lastTime,
  REPS_HIGH,
  REPS_LOW,
  repsAtTop,
  topKg,
  withWarmups,
  workingSets,
} from './strength';
import type {
  DayKind,
  PlanDay,
  PlannedExercise,
  PlannedWorkout,
  Session,
  SessionExercise,
  SetEntry,
} from './types';
import { inCatalog } from '../exercises/catalog';
import { isReadySession } from '../exercises/ready';

const day = (
  weekday: number,
  kind: DayKind,
  title: string,
  rest: Partial<Pick<PlanDay, 'time' | 'sauna' | 'note'>> = {},
): PlanDay => ({ weekday, kind, title, time: '06:00', sauna: false, note: '', ...rest });

export const defaultPlan: readonly PlanDay[] = [
  day(1, 'swim-easy', 'Easy swim 2 km', { note: 'Continuous, no stops' }),
  day(2, 'strength-legs', 'Legs', { sauna: true }),
  day(3, 'walk', 'Rest + walk'),
  day(4, 'strength-upper', 'Upper body', { sauna: true }),
  day(5, 'run', 'Run 25–30 min', { note: 'Moderate intensity' }),
  day(6, 'swim-intense', 'Intense swim', { time: '12:00' }),
  day(7, 'strength-shoulders', 'Shoulders, arms, core', { sauna: true }),
];

const byWeekday = (a: PlanDay, b: PlanDay) => a.weekday - b.weekday;

/** Swaps what two weekdays are for; each keeps its own time. */
export function swapDays(plan: readonly PlanDay[], a: number, b: number): PlanDay[] {
  const first = plan.find((entry) => entry.weekday === a);
  const second = plan.find((entry) => entry.weekday === b);
  if (!first || !second) return [...plan];
  return plan
    .map((entry) => {
      if (entry.weekday === a) return { ...second, weekday: a, time: first.time };
      if (entry.weekday === b) return { ...first, weekday: b, time: second.time };
      return entry;
    })
    .sort(byWeekday);
}

/** Everything `days` later: with 1, Monday's workout is on Tuesday and Sunday's on Monday. */
export const shiftPlan = (plan: readonly PlanDay[], days: number): PlanDay[] =>
  plan
    .map((entry) => ({ ...entry, weekday: ((((entry.weekday - 1 + days) % 7) + 7) % 7) + 1 }))
    .sort(byWeekday);

export const isSamePlan = (a: readonly PlanDay[], b: readonly PlanDay[]): boolean =>
  JSON.stringify([...a].sort(byWeekday)) === JSON.stringify([...b].sort(byWeekday));

/** Kettlebells first: the program for each strength day. */
export const programs: Partial<Record<DayKind, readonly string[]>> = {
  'strength-legs': [
    'kb-goblet-squat',
    'kb-split-squat-bulgarian',
    'kb-rdl-single-leg',
    'kb-swing',
    'kb-calf-raise-single-leg',
  ],
  'strength-upper': [
    'kb-floor-press',
    'kb-push-up',
    'kb-chest-fly',
    'kb-row',
    'kb-pullover',
    'kb-turkish-get-up',
    'kb-carry-suitcase',
  ],
  'strength-shoulders': [
    'kb-press',
    'kb-lateral-raise',
    'kb-rear-delt-raise',
    'kb-curl',
    'kb-curl-horns',
    'kb-floor-press-close',
    'kb-triceps-overhead',
    'kb-windmill',
  ],
};

export const strengthRules = [
  'Warm up for 5 minutes, then 1–3 lighter sets of each exercise.',
  '2–3 working sets of each exercise, slow and controlled.',
  'To failure, at 6–10 reps. Ten or more: take the next bell.',
  '4–9 working sets for each muscle group, about an hour in total.',
];

export type ExerciseInfo = Pick<
  SessionExercise,
  'exerciseId' | 'name' | 'perSide' | 'timed' | 'weights'
>;

/** What a workout keeps of an exercise from the library. */
export function exerciseInfo(id: string): ExerciseInfo | null {
  const exercise = inCatalog(id);
  if (!exercise) return null;
  return {
    exerciseId: id,
    name: exercise.name,
    perSide: exercise.perSide ?? false,
    timed: exercise.timed ?? false,
    weights: exercise.weights,
  };
}

const STARTING_REPS = 10;
const STARTING_SECONDS = 30;
/** Small muscles start on a light bell; swings, squats and hinges on a heavier one. */
const startingKg = (info: ExerciseInfo, bells: readonly number[]): number => {
  if (info.weights === 0) return 0;
  const muscles = (info.exerciseId ? inCatalog(info.exerciseId)?.main : undefined) ?? [];
  const big = muscles.some((muscle) => ['glutes', 'quads', 'hamstrings', 'lats'].includes(muscle));
  return bells[Math.min(bells.length - 1, big ? 2 : 0)] ?? 0;
};

/** What to aim for: the bell `hintFor` suggests, or last time's with one rep more. */
function aimFor(last: SessionExercise, bells: readonly number[]): { kg: number; reps: number } {
  const kg = topKg(last);
  const reps = repsAtTop(last) || STARTING_REPS;
  const hint = hintFor(last, bells);
  if (!hint) return { kg, reps };
  if (hint.kind === 'reps') return { kg, reps: Math.min(REPS_HIGH, reps + 1) };
  return { kg: hint.kg, reps: hint.kind === 'heavier' ? REPS_LOW : REPS_LOW + 2 };
}

/**
 * The sets an exercise starts with: as many as last time, with the weight and reps to aim for
 * today, so a workout that goes to plan is only ticked off. What the plan gives the exercise comes
 * before that. A lighter week goes down instead.
 */
export function startingSets(
  data: Pick<HealthData, 'sessions' | 'prefs'>,
  session: Pick<Session, 'id' | 'date'>,
  info: ExerciseInfo,
  deload: boolean,
  planned?: PlannedExercise,
): SetEntry[] {
  const { bells, warmups } = data.prefs;
  const last = lastTime(data.sessions, session, info);
  const count = planned?.sets ?? (last ? Math.max(1, workingSets(last).length) : 2);
  const usual = last
    ? { kg: topKg(last), reps: repsAtTop(last) || STARTING_REPS }
    : { kg: startingKg(info, bells), reps: info.timed ? STARTING_SECONDS : STARTING_REPS };
  const aim = last && !deload ? aimFor(last, bells) : usual;
  const wanted = planned ? { kg: planned.kg ?? aim.kg, reps: planned.reps } : aim;
  const { kg, reps } = deload ? { ...wanted, kg: deloadKg(wanted.kg, bells) } : wanted;
  const work = Array.from({ length: count }, () => ({ kg, reps, done: false, warmup: false }));
  return warmups && !info.timed ? withWarmups(work, bells) : work;
}

/** An exercise as a workout on that day starts with it. */
export function startingExercise(
  data: HealthData,
  session: Pick<Session, 'id' | 'date'>,
  info: ExerciseInfo,
  planned?: PlannedExercise,
): Omit<SessionExercise, 'id'> {
  const deload = data.deloadWeeks.has(mondayOf(session.date));
  const ordinary = ordinarySessions(data);
  // Only ever done in lighter weeks: that is still better to go by than nothing.
  const sessions = lastTime(ordinary, session, info) ? ordinary : data.sessions;
  const sets = startingSets({ ...data, sessions }, session, info, deload, planned);
  return { ...info, done: false, toFailure: null, sets };
}

/** A ready workout against the clock has exercises of its own, so it is not such a day's workout. */
const lastOfKind = (data: HealthData, date: string, kind: DayKind): Session | undefined =>
  data.sessions.findLast(
    (session) =>
      session.kind === kind && session.date < date && isLogged(session) && !isReadySession(session),
  );

/**
 * The new exercises a day should start with. Once a workout of that kind is logged after them, what
 * was done last time is the better start: it has them, with the user's own changes and weights.
 */
export function plannedWorkout(
  data: HealthData,
  date: string,
  kind: DayKind,
): PlannedWorkout | null {
  const latest = data.workouts
    .filter((workout) => workout.kind === kind && workout.startsOn <= date)
    .reduce<PlannedWorkout | null>(
      (best, workout) => (best && best.startsOn > workout.startsOn ? best : workout),
      null,
    );
  const last = lastOfKind(data, date, kind);
  if (!latest || !last) return latest;
  const isReplaced = last.date >= latest.startsOn && (last.startedAt ?? last.date) > latest.savedAt;
  return isReplaced ? null : latest;
}

/** The new exercises, or the last workout's of this kind, or the program's when there is none. */
export function startingExercises(data: HealthData, date: string, kind: DayKind): string[] {
  const planned = plannedWorkout(data, date, kind);
  if (planned) return planned.exercises.map((exercise) => exercise.exerciseId);
  const ids =
    lastOfKind(data, date, kind)?.exercises.flatMap((exercise) => exercise.exerciseId ?? []) ?? [];
  return ids.length > 0 ? ids : [...(programs[kind] ?? programs['strength-legs'] ?? [])];
}
