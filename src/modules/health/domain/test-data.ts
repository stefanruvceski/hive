// Jest only: small builders for Health's data.
import { healthData, type HealthData, type HealthParts } from './health-data';
import { defaultPlan } from './plan';
import { defaultPrefs } from './prefs';
import type { Activity, Night, Session, SessionExercise, SleepStage, Wellness } from './types';

export const testData = (parts: Partial<HealthParts> = {}): HealthData =>
  healthData({
    prefs: defaultPrefs,
    plan: defaultPlan,
    weekPlans: new Map(),
    workouts: [],
    activities: [],
    sessions: [],
    weights: [],
    wellness: [],
    nights: [],
    intensity: [],
    doneByHand: new Set(),
    deloadWeeks: new Set(),
    ...parts,
  });

export const activity = (date: string, type: string, more: Partial<Activity> = {}): Activity => ({
  id: `${type}-${date}-${more.time ?? ''}`,
  date,
  time: '06:05',
  type,
  name: type,
  seconds: 1800,
  elapsedSeconds: 1800,
  meters: 0,
  averageHr: null,
  maxHr: null,
  load: null,
  details: {},
  ...more,
});

/** `sets` as [kg, reps]. */
export const exercise = (
  exerciseId: string,
  sets: readonly (readonly [number, number])[],
  more: Partial<SessionExercise> = {},
): SessionExercise => ({
  id: `row-${exerciseId}`,
  exerciseId,
  name: exerciseId,
  perSide: false,
  timed: false,
  weights: 1,
  done: true,
  toFailure: null,
  sets: sets.map(([kg, reps]) => ({ kg, reps, done: true, warmup: false })),
  ...more,
});

export const session = (
  date: string,
  exercises: SessionExercise[],
  more: Partial<Session> = {},
): Session => ({
  id: `session-${date}`,
  date,
  kind: 'strength-legs',
  title: 'Legs',
  startedAt: null,
  finishedAt: null,
  finished: true,
  saunaMinutes: 0,
  note: '',
  exercises,
  watchSyncedAt: null,
  workSeconds: null,
  restSeconds: null,
  rests: null,
  ...more,
});

export const wellness = (date: string, more: Partial<Wellness> = {}): Wellness => ({
  date,
  hrv: null,
  restingHr: null,
  sleepSeconds: null,
  sleepScore: null,
  sleepingHr: null,
  steps: null,
  respiration: null,
  oxygen: null,
  stress: null,
  ...more,
});

/** A night that starts at 23:00 UTC the evening before, with stages of [kind, minutes]. */
export function night(
  date: string,
  stages: readonly (readonly [SleepStage['kind'], number])[],
  startMinutes = 0,
): Night {
  let at = Date.parse(`${date}T00:00:00Z`) / 1000 - 3600 + startMinutes * 60;
  const start = at;
  const list = stages.map(([kind, minutes]) => {
    const stage = { kind, start: at, end: at + minutes * 60 };
    at = stage.end;
    return stage;
  });
  return { date, start, end: at, offsetMinutes: 60, source: 'watch', stages: list };
}
