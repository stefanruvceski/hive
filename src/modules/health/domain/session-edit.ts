// Changing a workout that is going on. Pure: each function gives back a new workout.
import { bellAtMost, heavierBell, lighterBell, withSetDone } from './strength';
import type { Session, SessionExercise, SetEntry } from './types';

const change = (
  session: Session,
  exerciseId: string,
  edit: (exercise: SessionExercise) => SessionExercise,
): Session => ({
  ...session,
  exercises: session.exercises.map((exercise) =>
    exercise.id === exerciseId ? edit(exercise) : exercise,
  ),
});

export const tickSet = (session: Session, id: string, index: number, done: boolean): Session =>
  change(session, id, (exercise) => withSetDone(exercise, index, done));

/** Whether an exercise is done with bells, and not with plates. */
export const onBells = (exercise: Pick<SessionExercise, 'exerciseId'>): boolean =>
  exercise.exerciseId === null || exercise.exerciseId.startsWith('kb-');

const PLATE_STEP = 2.5;

/** One step up or down: the next bell, or 2.5 kg for bars and dumbbells. */
export function stepKg(
  exercise: SessionExercise,
  kg: number,
  up: boolean,
  bells: readonly number[],
): number {
  if (!onBells(exercise)) return Math.max(0, kg + (up ? PLATE_STEP : -PLATE_STEP));
  if (up) return heavierBell(kg, bells) ?? kg;
  // Under the lightest bell there is only bodyweight.
  return lighterBell(kg, bells) ?? 0;
}

const isSame = (a: SetEntry, b: SetEntry) => a.kg === b.kg && a.warmup === b.warmup;

/**
 * Changes a set's weight. The working sets after it that had the same weight follow, so going up a
 * bell is one tap and not one for each set; what is already done stays.
 */
export const setKg = (session: Session, id: string, index: number, kg: number): Session =>
  change(session, id, (exercise) => {
    const before = exercise.sets[index];
    if (!before) return exercise;
    return {
      ...exercise,
      sets: exercise.sets.map((set, at) =>
        at === index || (at > index && !set.done && isSame(set, before)) ? { ...set, kg } : set,
      ),
    };
  });

const MAX_REPS = 999;

export const setReps = (session: Session, id: string, index: number, reps: number): Session =>
  change(session, id, (exercise) => ({
    ...exercise,
    sets: exercise.sets.map((set, at) =>
      at === index ? { ...set, reps: Math.min(MAX_REPS, Math.max(1, reps)) } : set,
    ),
  }));

/** One more like the last one. */
export const addSet = (session: Session, id: string): Session =>
  change(session, id, (exercise) => {
    const last = exercise.sets.at(-1) ?? { kg: 0, reps: 10 };
    const next = { kg: last.kg, reps: last.reps, done: false, warmup: false };
    return { ...exercise, done: false, sets: [...exercise.sets, next] };
  });

/** Takes away the last set; an exercise always keeps one. */
export const dropSet = (session: Session, id: string): Session =>
  change(session, id, (exercise) => {
    if (exercise.sets.length < 2) return exercise;
    const sets = exercise.sets.slice(0, -1);
    return { ...exercise, sets, done: sets.every((set) => set.done) };
  });

export const setToFailure = (session: Session, id: string, toFailure: boolean): Session =>
  change(session, id, (exercise) => ({ ...exercise, toFailure }));

export const addExercise = (session: Session, exercise: SessionExercise): Session => ({
  ...session,
  exercises: [...session.exercises, exercise],
});

export const removeExercise = (session: Session, id: string): Session => ({
  ...session,
  exercises: session.exercises.filter((exercise) => exercise.id !== id),
});

/** Puts a removed exercise back where it was, whatever has changed since. */
export function restoreExercise(session: Session, exercise: SessionExercise, at: number): Session {
  if (session.exercises.some((entry) => entry.id === exercise.id)) return session;
  const exercises = [...session.exercises];
  exercises.splice(at, 0, exercise);
  return { ...session, exercises };
}

/** One place up or down in the workout. */
export function moveExercise(session: Session, id: string, by: -1 | 1): Session {
  const from = session.exercises.findIndex((exercise) => exercise.id === id);
  const to = from + by;
  const exercise = session.exercises[from];
  if (!exercise || to < 0 || to >= session.exercises.length) return session;
  const exercises = session.exercises.filter((entry) => entry !== exercise);
  exercises.splice(to, 0, exercise);
  return { ...session, exercises };
}

/**
 * What a finished workout keeps: what was ticked off. When nothing was, all of it was done without
 * ticking, and all of it counts.
 */
export function finishedSession(session: Session): Session {
  const ticked = session.exercises
    .map((exercise) => ({ ...exercise, sets: exercise.sets.filter((set) => set.done) }))
    .filter((exercise) => exercise.sets.length > 0);
  const all = session.exercises.map((exercise) => ({
    ...exercise,
    sets: exercise.sets.map((set) => ({ ...set, done: true })),
  }));
  return {
    ...session,
    exercises: (ticked.length > 0 ? ticked : all).map((exercise) => ({ ...exercise, done: true })),
  };
}

/** Rounds of a workout against the clock as sets: one for each time a station was done. */
export function roundsToSets(
  kg: number,
  reps: number,
  rounds: number,
  bells: readonly number[],
): SetEntry[] {
  const bell = kg > 0 ? bellAtMost(kg, bells) : 0;
  return Array.from({ length: rounds }, () => ({ kg: bell, reps, done: true, warmup: false }));
}
