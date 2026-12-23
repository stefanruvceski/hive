// What Health knows about a person. Values of the lists below are stored: never rename them.

/** What a day of the plan is for. */
export const dayKinds = [
  'swim-easy',
  'swim-intense',
  'run',
  'strength-legs',
  'strength-upper',
  'strength-shoulders',
  'walk',
  'rest',
] as const;
export type DayKind = (typeof dayKinds)[number];

export type PlanDay = {
  /** 1 = Monday … 7 = Sunday. */
  weekday: number;
  kind: DayKind;
  title: string;
  /** `HH:MM` */
  time: string;
  sauna: boolean;
  note: string;
};

/** One exercise of a strength day, as the plan gives it. */
export type PlannedExercise = {
  exerciseId: string;
  sets: number;
  /** Seconds for a timed exercise. */
  reps: number;
  /** Null = the app picks it from what was lifted before. */
  kg: number | null;
};

/** New exercises for one kind of strength day, from a day on. */
export type PlannedWorkout = {
  startsOn: string;
  kind: DayKind;
  /** ISO moment. */
  savedAt: string;
  exercises: readonly PlannedExercise[];
};

/** What the watch only sometimes sends. */
export type ActivityDetails = {
  /** Seconds in each heart rate zone, and the upper bound of each zone. */
  zoneSeconds?: number[];
  zoneLimits?: number[];
  description?: string;
  calories?: number;
  elevation?: number;
  /** m/s */
  averageSpeed?: number;
  maxSpeed?: number;
  cadence?: number;
  stride?: number;
  watts?: number;
  normalizedWatts?: number;
  trimp?: number;
  intensity?: number;
  efficiency?: number;
  decoupling?: number;
  fitness?: number;
  fatigue?: number;
  restingHr?: number;
  thresholdHr?: number;
  poolLength?: number;
  lengths?: number;
  effort?: number;
  /** 1 strong … 5 weak. */
  feel?: number;
  temperature?: number;
  laps?: number;
  device?: string;
};

/** A workout the watch recorded, from intervals.icu. */
export type Activity = {
  id: string;
  /** Local day and `HH:MM`. */
  date: string;
  time: string;
  /** intervals.icu's type: Swim, Run, WeightTraining… */
  type: string;
  name: string;
  seconds: number;
  elapsedSeconds: number;
  meters: number;
  averageHr: number | null;
  maxHr: number | null;
  load: number | null;
  details: ActivityDetails;
};

/** One rep of an interval workout. */
export type Interval = {
  type: string;
  meters: number;
  seconds: number;
  averageHr: number | null;
  maxHr: number | null;
};

export type SetEntry = {
  /** Of one weight; an exercise with a weight in each hand counts it twice. */
  kg: number;
  /** Seconds for a timed exercise. */
  reps: number;
  done: boolean;
  warmup: boolean;
};

export type SessionExercise = {
  /** The row's own id. */
  id: string;
  /** In the library or among the user's own; null for a name nothing matches (old history). */
  exerciseId: string | null;
  name: string;
  perSide: boolean;
  timed: boolean;
  /** 2 = a weight in each hand. */
  weights: number;
  done: boolean;
  /** Whether the last set went to failure; null = not said. */
  toFailure: boolean | null;
  sets: SetEntry[];
};

export type Session = {
  id: string;
  date: string;
  kind: DayKind;
  title: string;
  /** ISO moments. */
  startedAt: string | null;
  finishedAt: string | null;
  /** False while the workout is going on. */
  finished: boolean;
  /** 0 = no sauna. */
  saunaMinutes: number;
  note: string;
  exercises: SessionExercise[];
  /** When the sets were copied into the watch's activity. */
  watchSyncedAt: string | null;
  /** From the watch: seconds of work, of rest, and the number of rests. */
  workSeconds: number | null;
  restSeconds: number | null;
  rests: number | null;
};

export const weightSources = ['manual', 'watch', 'health-connect'] as const;
export type WeightSource = (typeof weightSources)[number];
export type Weight = { date: string; kg: number; source: WeightSource };

/** One day of recovery data; the night belongs to the day you wake up. */
export type Wellness = {
  date: string;
  hrv: number | null;
  restingHr: number | null;
  sleepSeconds: number | null;
  sleepScore: number | null;
  sleepingHr: number | null;
  steps: number | null;
  respiration: number | null;
  oxygen: number | null;
  stress: number | null;
};

export type SleepStageKind = 'awake' | 'light' | 'deep' | 'rem' | 'asleep';
/** Epoch seconds. "asleep" = sleep without a stage. */
export type SleepStage = { start: number; end: number; kind: SleepStageKind };
export type Night = {
  date: string;
  start: number;
  end: number;
  /** Minutes from UTC at bedtime, for clock labels. */
  offsetMinutes: number;
  source: string;
  stages: SleepStage[];
};

/** Garmin's intensity minutes of a day, and how many of them workouts account for. */
export type IntensityDay = {
  date: string;
  moderate: number;
  vigorous: number;
  inWorkouts: number;
};

/** Whether a workout of this type does what a day of `kind` is for. */
export function matchesKind(kind: DayKind, type: string): boolean {
  if (kind === 'swim-easy' || kind === 'swim-intense') return isSwim(type);
  if (kind === 'run') return isRun(type);
  if (kind === 'walk') return isWalk(type);
  return isStrength(kind) && isStrengthType(type);
}

export const isSwim = (type: string) => type === 'Swim' || type === 'OpenWaterSwim';
export const isRun = (type: string) =>
  type === 'Run' || type === 'TrailRun' || type === 'VirtualRun';
export const isWalk = (type: string) => type === 'Walk' || type === 'Hike';
export const isStrengthType = (type: string) =>
  type === 'WeightTraining' || type === 'Workout' || type === 'Crossfit';

export const isStrength = (kind: DayKind) => kind.startsWith('strength-');
export const isRest = (kind: DayKind) => kind === 'rest' || kind === 'walk';

export const dayKindNames: Record<DayKind, string> = {
  'swim-easy': 'Easy swim',
  'swim-intense': 'Intense swim',
  run: 'Run',
  'strength-legs': 'Strength: legs',
  'strength-upper': 'Strength: upper body',
  'strength-shoulders': 'Strength: shoulders, arms, core',
  walk: 'Rest + walk',
  rest: 'Rest',
};

/** Seconds per 100 m, once the swim is long enough to say. */
export const pacePer100 = (activity: Activity): number | null =>
  activity.meters > 50 && activity.seconds > 0 ? activity.seconds / (activity.meters / 100) : null;

/** Seconds per kilometre. */
export const pacePerKm = (activity: Activity): number | null =>
  activity.meters > 300 && activity.seconds > 0
    ? activity.seconds / (activity.meters / 1000)
    : null;

/** Seconds in one zone (1-based). */
export const zoneSeconds = (activity: Activity, zone: number): number =>
  activity.details.zoneSeconds?.[zone - 1] ?? 0;

/** Seconds in zone 4 and above. */
export const intenseSeconds = (activity: Activity): number =>
  (activity.details.zoneSeconds ?? []).slice(3).reduce((total, seconds) => total + seconds, 0);
