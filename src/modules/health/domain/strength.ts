// Weights, reps and progress of a strength workout.
import { countLabel } from '@/utils/plural';

import { isLogged } from './health-data';
import { formatDuration, formatKg, formatNumber, sum } from './numbers';
import type { DayKind, Session, SessionExercise, SetEntry } from './types';

/** Working sets go to failure between these. */
export const REPS_LOW = 6;
export const REPS_HIGH = 10;
const DELOAD = 0.7;

export const workingSets = (exercise: SessionExercise): SetEntry[] =>
  exercise.sets.filter((set) => !set.warmup);

export const topKg = (exercise: SessionExercise): number =>
  Math.max(0, ...workingSets(exercise).map((set) => set.kg));

/** The fewest reps done with the heaviest weight: what the next weight is decided on. */
export function repsAtTop(exercise: SessionExercise): number {
  const top = topKg(exercise);
  const reps = workingSets(exercise)
    .filter((set) => set.kg === top && set.reps > 0)
    .map((set) => set.reps);
  return reps.length === 0 ? 0 : Math.min(...reps);
}

/** Kilograms moved: both sides, and both hands, do the work. */
export function volumeOf(exercise: SessionExercise): number {
  if (exercise.timed) return 0;
  const once = sum(workingSets(exercise).map((set) => set.kg * set.reps));
  return once * (exercise.perSide ? 2 : 1) * Math.max(1, exercise.weights);
}

/** "24 kg × 10, 10, 8", and one line for each weight. */
export function setLines(exercise: SessionExercise): string[] {
  const lines = new Map<number, number[]>();
  for (const { kg, reps } of workingSets(exercise)) lines.set(kg, [...(lines.get(kg) ?? []), reps]);
  return [...lines].map(([kg, reps]) => {
    const amounts = reps.map((value) => (exercise.timed ? formatDuration(value) : String(value)));
    const weight = kg > 0 ? `${exercise.weights === 2 ? '2 × ' : ''}${formatKg(kg)} × ` : '';
    return `${weight}${amounts.join(', ')}${kg === 0 && !exercise.timed ? ' reps' : ''}`;
  });
}

/** The exercises that count: the ticked ones, or all of a finished workout. */
export const doneExercises = (session: Session): SessionExercise[] =>
  session.exercises.filter((exercise) => exercise.done || session.finished);

export const sessionVolume = (session: Session): number =>
  sum(doneExercises(session).map(volumeOf));

export const sessionSets = (session: Session): number =>
  sum(doneExercises(session).map((exercise) => workingSets(exercise).length));

/** `timed`: swings done for twenty seconds don't compare with twenty swings. */
export type ExerciseKey = Pick<SessionExercise, 'exerciseId' | 'name' | 'timed'>;

/** Old history may have a name only. */
export const isSameExercise = (a: ExerciseKey, b: ExerciseKey): boolean =>
  a.timed === b.timed &&
  (a.exerciseId !== null && b.exerciseId !== null
    ? a.exerciseId === b.exerciseId
    : a.name.trim().toLowerCase() === b.name.trim().toLowerCase());

// ---------------------------------------------------------------- the next weight

export const heavierBell = (kg: number, bells: readonly number[]): number | null =>
  bells.find((bell) => bell > kg + 0.01) ?? null;

export const lighterBell = (kg: number, bells: readonly number[]): number | null =>
  bells.findLast((bell) => bell < kg - 0.01) ?? null;

/** The heaviest bell that is not over `kg`; the lightest one when they all are. */
export const bellAtMost = (kg: number, bells: readonly number[]): number =>
  bells.findLast((bell) => bell <= kg + 0.01) ?? bells[0] ?? kg;

export type Hint =
  | { kind: 'heavier' | 'lighter'; lastKg: number; lastReps: number; kg: number }
  | { kind: 'reps'; lastKg: number; lastReps: number };

/** What to do this time, from how the exercise went last time. */
export function hintFor(last: SessionExercise | null, bells: readonly number[]): Hint | null {
  if (!last || last.timed) return null;
  const lastKg = topKg(last);
  const lastReps = repsAtTop(last);
  if (lastKg <= 0 || lastReps <= 0) return null;
  // Eight reps with some left in the tank say the same as ten to failure: too light.
  const easy = lastReps >= REPS_HIGH || (last.toFailure === false && lastReps >= 8);
  const kg = easy
    ? heavierBell(lastKg, bells)
    : lastReps < REPS_LOW
      ? lighterBell(lastKg, bells)
      : null;
  if (kg === null) return { kind: 'reps', lastKg, lastReps };
  return { kind: easy ? 'heavier' : 'lighter', lastKg, lastReps, kg };
}

export function hintText(hint: Hint): string {
  const last = `Last time ${formatKg(hint.lastKg)} × ${hint.lastReps}.`;
  if (hint.kind === 'heavier') return `${last} Take ${formatKg(hint.kg)} today.`;
  if (hint.kind === 'lighter') return `${last} Take ${formatKg(hint.kg)} and own every rep.`;
  return `${last} Same weight, one more rep.`;
}

/** About 40% and 70% of the working weight, on bells that exist; none for light work. */
export function warmupSets(kg: number, bells: readonly number[]): SetEntry[] {
  if (kg < 10) return [];
  const sets: SetEntry[] = [];
  for (const [share, reps] of [
    [0.4, 8],
    [0.7, 5],
  ] as const) {
    const bell = bells.findLast((size) => size <= kg * share + 0.01);
    if (bell === undefined || bell >= kg || sets.some((set) => set.kg === bell)) continue;
    sets.push({ kg: bell, reps, done: false, warmup: true });
  }
  return sets;
}

/** Fresh warm-ups in front of the working sets, in place of the old ones. */
export function withWarmups(sets: readonly SetEntry[], bells: readonly number[]): SetEntry[] {
  const work = sets.filter((set) => !set.warmup);
  return [...warmupSets(Math.max(0, ...work.map((set) => set.kg)), bells), ...work];
}

/** The bell for a lighter week. */
export const deloadKg = (kg: number, bells: readonly number[]): number =>
  kg <= 0 ? kg : bellAtMost(kg * DELOAD, bells);

// ---------------------------------------------------------------- history and records

export type ExercisePoint = { date: string; kg: number; reps: number; volume: number };

/** One point for each logged workout with the exercise, oldest first. */
export function exerciseHistory(
  sessions: readonly Session[],
  exercise: ExerciseKey,
): ExercisePoint[] {
  const points: ExercisePoint[] = [];
  for (const session of sessions) {
    if (!isLogged(session)) continue;
    const entry = doneExercises(session).find((other) => isSameExercise(other, exercise));
    if (!entry || workingSets(entry).length === 0) continue;
    points.push({
      date: session.date,
      kg: topKg(entry),
      reps: repsAtTop(entry),
      volume: volumeOf(entry),
    });
  }
  return points;
}

export const exerciseKeyOf = ({ exerciseId, name, timed }: ExerciseKey): string =>
  `${exerciseId ?? name.trim().toLowerCase()}/${timed}`;

/** The exercises done most often in the last forty workouts, more than once each. */
export function favourites(sessions: readonly Session[], count = 6): SessionExercise[] {
  const seen = new Map<string, { exercise: SessionExercise; times: number }>();
  for (const session of sessions.slice(-40)) {
    for (const exercise of doneExercises(session)) {
      const key = exerciseKeyOf(exercise);
      seen.set(key, { exercise, times: (seen.get(key)?.times ?? 0) + 1 });
    }
  }
  return [...seen.values()]
    .filter(({ times }) => times > 1)
    .sort((a, b) => b.times - a.times)
    .slice(0, count)
    .map(({ exercise }) => exercise);
}

/** The exercise in the latest workout before `session` that has it. */
export function lastTime(
  sessions: readonly Session[],
  session: Pick<Session, 'id' | 'date'>,
  exercise: ExerciseKey,
): SessionExercise | null {
  for (let index = sessions.length - 1; index >= 0; index -= 1) {
    const other = sessions[index];
    if (!other || other.id === session.id || other.date > session.date || !isLogged(other)) {
      continue;
    }
    const entry = doneExercises(other).find((candidate) => isSameExercise(candidate, exercise));
    if (entry && workingSets(entry).length > 0) return entry;
  }
  return null;
}

export type PersonalRecord = {
  kind: 'weight' | 'reps' | 'volume';
  kg: number;
  reps: number;
  volume: number;
};

/** Heavier than ever, more reps with the heaviest weight, or more volume; null without history. */
export function recordOf(
  exercise: SessionExercise,
  before: readonly ExercisePoint[],
): PersonalRecord | null {
  const best = before.reduce<Lift | null>(bestOf, null);
  return recordAgainst(best, liftOf(exercise));
}

/** `kg` is the heaviest weight, `reps` the most done with it, `volume` the most in one workout. */
type Lift = Omit<PersonalRecord, 'kind'>;

const liftOf = (exercise: SessionExercise): Lift => ({
  kg: topKg(exercise),
  reps: repsAtTop(exercise),
  volume: volumeOf(exercise),
});

function bestOf(best: Lift | null, { kg, reps, volume }: Lift): Lift {
  if (!best) return { kg, reps, volume };
  return {
    kg: Math.max(best.kg, kg),
    reps: kg > best.kg ? reps : kg === best.kg ? Math.max(best.reps, reps) : best.reps,
    volume: Math.max(best.volume, volume),
  };
}

function recordAgainst(best: Lift | null, now: Lift): PersonalRecord | null {
  if (!best || now.reps <= 0) return null;
  if (now.kg > best.kg) return { kind: 'weight', ...now };
  if (now.kg === best.kg && now.reps > best.reps) return { kind: 'reps', ...now };
  return now.volume > best.volume ? { kind: 'volume', ...now } : null;
}

export function recordText(exercise: SessionExercise, record: PersonalRecord): string {
  if (record.kind === 'volume') return `${exercise.name}: ${formatKg(record.volume)} in total`;
  if (exercise.timed) return `${exercise.name}: ${formatDuration(record.reps)}`;
  const weight = record.kg > 0 ? `${formatKg(record.kg)} × ` : '';
  return `${exercise.name}: ${weight}${record.reps}${record.kg > 0 ? '' : ' reps'}`;
}

export function sessionRecords(
  sessions: readonly Session[],
  session: Session,
): { exercise: SessionExercise; record: PersonalRecord }[] {
  const earlier = sessions.filter((other) => other.id !== session.id && other.date < session.date);
  return doneExercises(session).flatMap((exercise) => {
    const record = recordOf(exercise, exerciseHistory(earlier, exercise));
    return record ? [{ exercise, record }] : [];
  });
}

/** Every record ever set, oldest first. One pass, so years of history stay cheap. */
export function allRecords(sessions: readonly Session[]): { date: string; name: string }[] {
  const bests = new Map<string, Lift>();
  const records: { date: string; name: string }[] = [];
  for (const session of sessions) {
    if (!isLogged(session)) continue;
    for (const exercise of doneExercises(session)) {
      if (workingSets(exercise).length === 0) continue;
      const key = exerciseKeyOf(exercise);
      const best = bests.get(key) ?? null;
      const now = liftOf(exercise);
      if (recordAgainst(best, now)) records.push({ date: session.date, name: exercise.name });
      bests.set(key, bestOf(best, now));
    }
  }
  return records;
}

// ---------------------------------------------------------------- how a workout went

export type Trend = 'up' | 'same' | 'down';

export function trendOf(now: SessionExercise, before: SessionExercise | null): Trend | null {
  if (!before || workingSets(before).length === 0 || workingSets(now).length === 0) return null;
  const difference = topKg(now) - topKg(before) || repsAtTop(now) - repsAtTop(before);
  return difference > 0 ? 'up' : difference < 0 ? 'down' : 'same';
}

const previousOf = (sessions: readonly Session[], session: Session): Session | null =>
  sessions.findLast(
    (other) =>
      other.id !== session.id &&
      other.kind === session.kind &&
      other.date < session.date &&
      isLogged(other),
  ) ?? null;

/** Percent more (or less) lifted than in the last workout of the same kind. */
export function volumeChange(sessions: readonly Session[], session: Session): number | null {
  const now = sessionVolume(session);
  const before = previousOf(sessions, session);
  const past = before ? sessionVolume(before) : 0;
  return past > 0 && now > 0 ? Math.round((now / past - 1) * 100) : null;
}

/** "Work 18 min · rest 55 min · 2:40 between sets", once the watch has said so. */
export function restLine(session: Session): string | null {
  if (session.workSeconds === null || session.restSeconds === null) return null;
  const between = session.rests
    ? ` · ${formatDuration(session.restSeconds / session.rests)} between sets`
    : '';
  return `Work ${Math.round(session.workSeconds / 60)} min · rest ${Math.round(session.restSeconds / 60)} min${between}`;
}

export function reviewSession(
  sessions: readonly Session[],
  session: Session,
  watch: { seconds: number; averageHr: number | null } | null,
): string[] {
  const volume = sessionVolume(session);
  const change = volumeChange(sessions, session);
  const lines = [
    [
      countLabel(doneExercises(session).length, 'exercise'),
      volume > 0 ? `${formatNumber(volume)} kg lifted` : null,
      change === null ? null : `${change >= 0 ? '+' : '−'}${Math.abs(change)}% vs last time`,
    ]
      .filter(Boolean)
      .join(' · '),
  ];
  const records = sessionRecords(sessions, session);
  if (records.length > 0) {
    lines.push(
      `Record: ${records.map(({ exercise, record }) => recordText(exercise, record)).join(', ')}`,
    );
  }
  if (watch) {
    const minutes = watch.seconds / 60;
    const density = volume > 0 && minutes > 0 ? ` · ${Math.round(volume / minutes)} kg/min` : '';
    const heart = watch.averageHr ? ` · avg HR ${Math.round(watch.averageHr)}` : '';
    lines.push(`Watch: ${Math.round(minutes)} min${heart}${density}`);
  }
  const rest = restLine(session);
  if (rest) lines.push(rest);
  if (session.saunaMinutes > 0) lines.push(`Sauna ${session.saunaMinutes} min`);
  return lines;
}

// ---------------------------------------------------------------- the workout going on

export type LivePosition = { exercise: number; set: number };

/** The first set that is not done yet. */
export function currentSet(exercises: readonly SessionExercise[]): LivePosition | null {
  for (const [index, exercise] of exercises.entries()) {
    if (exercise.done) continue;
    const set = exercise.sets.findIndex((entry) => !entry.done);
    if (set >= 0) return { exercise: index, set };
  }
  return null;
}

/** Ticks (or unticks) one set; an exercise is done once all of its sets are. */
export function withSetDone(
  exercise: SessionExercise,
  index: number,
  done: boolean,
): SessionExercise {
  const sets = exercise.sets.map((set, at) => (at === index ? { ...set, done } : set));
  return { ...exercise, sets, done: sets.length > 0 && sets.every((set) => set.done) };
}

export const strengthKinds: readonly DayKind[] = [
  'strength-legs',
  'strength-upper',
  'strength-shoulders',
];
