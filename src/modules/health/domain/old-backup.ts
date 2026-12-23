// Reads a backup file of the first Health app ("stride-backup-….json"). Pure: gives back what to
// store. Anything damaged or unknown in it is skipped, never guessed.
import { newId } from '@/utils/ids';
import { isIsoDate } from '@/utils/iso-date';

import { parseActivities } from './intervals-parse';
import { exerciseFromOld } from './old-names';
import { type ExerciseInfo, exerciseInfo } from './plan';
import {
  defaultTargets,
  type Goal,
  type GoalKind,
  goalKinds,
  type Prefs,
  type Ring,
  type RingKind,
  ringKinds,
} from './prefs';
import type {
  Activity,
  DayKind,
  IntensityDay,
  Night,
  PlanDay,
  Session,
  SessionExercise,
  SetEntry,
  SleepStageKind,
  Weight,
  Wellness,
} from './types';

type Json = Record<string, unknown>;

export type OldBackup = {
  prefs: Partial<Prefs>;
  /** By Monday, and `default`. */
  plans: Map<string, PlanDay[]>;
  activities: Activity[];
  sessions: Session[];
  weights: Weight[];
  wellness: Wellness[];
  nights: Night[];
  intensity: IntensityDay[];
  doneByHand: string[];
  deloadWeeks: string[];
  coach: { kind: 'week' | 'day'; date: string; text: string }[];
};

export class NotAnOldBackupError extends Error {
  constructor() {
    super('This file is not a backup of the first Health app.');
    this.name = 'NotAnOldBackupError';
  }
}

const object = (value: unknown): Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Json) : {};
const list = (value: unknown): Json[] => (Array.isArray(value) ? value.map(object) : []);
const text = (value: unknown): string => (typeof value === 'string' ? value : '');
const number = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;
const dates = (value: unknown): string[] =>
  (Array.isArray(value) ? value : []).filter(
    (day): day is string => typeof day === 'string' && isIsoDate(day),
  );

const kinds: Record<string, DayKind> = {
  SWIM_EASY: 'swim-easy',
  SWIM_INTENSE: 'swim-intense',
  RUN: 'run',
  STRENGTH_LEGS: 'strength-legs',
  STRENGTH_UPPER: 'strength-upper',
  STRENGTH_SHOULDERS_CORE: 'strength-shoulders',
  REST_WALK: 'walk',
  REST: 'rest',
};

const stageKinds: Record<string, SleepStageKind> = {
  AWAKE: 'awake',
  LIGHT: 'light',
  DEEP: 'deep',
  REM: 'rem',
  ASLEEP: 'asleep',
};

const sources: Record<string, Weight['source']> = {
  Garmin: 'watch',
  'Health Connect': 'health-connect',
};

function planDays(value: unknown): PlanDay[] {
  const days = list(value).flatMap((row): PlanDay[] => {
    const weekday = number(row['dow']);
    const kind = kinds[text(row['kind'])];
    if (!kind || weekday === null || weekday < 1 || weekday > 7) return [];
    const time = text(row['time']).trim().padStart(5, '0');
    return [
      {
        weekday,
        kind,
        title: text(row['title']),
        time: /^\d{2}:\d{2}$/.test(time) ? time : '06:00',
        sauna: row['sauna'] === true,
        note: text(row['note']),
      },
    ];
  });
  return days.length === 7 && new Set(days.map((day) => day.weekday)).size === 7 ? days : [];
}

/** Old names say it when the reps are for one side. */
const oneSided =
  /single[- ](arm|leg)|one[- ](arm|leg)|alternating|per side|split squat|lunge|step[- ]up|suitcase/i;

function exerciseOf(row: Json, finished: boolean): SessionExercise | null {
  const name = text(row['name']).trim();
  if (!name) return null;
  const id = exerciseFromOld(text(row['dbId']) || null, name);
  const known = id ? exerciseInfo(id) : null;
  const perSide = typeof row['perSide'] === 'boolean' ? row['perSide'] : null;
  const info: ExerciseInfo = {
    exerciseId: id,
    name: known?.name ?? name,
    perSide: perSide ?? known?.perSide ?? oneSided.test(name),
    // The old app counted reps for everything.
    timed: false,
    // Its weights were of one bell too, so old and new workouts compare like for like.
    weights: known?.weights ?? 1,
  };
  // An absent field had its default left out of the file.
  const done = row['done'] !== false;
  const saved = list(row['setList']).map((set): SetEntry => ({
    kg: number(set['kg']) ?? 0,
    reps: Math.round(number(set['reps']) ?? 0),
    done: set['done'] === true || finished,
    warmup: set['warmup'] === true,
  }));
  const count = Math.max(1, Math.round(number(row['sets']) ?? 3));
  const sets =
    saved.length > 0
      ? saved
      : Array.from({ length: Math.min(count, 20) }, () => ({
          kg: number(row['weightKg']) ?? 0,
          reps: Math.round(number(row['reps']) ?? 10),
          done,
          warmup: false,
        }));
  const toFailure = typeof row['toFailure'] === 'boolean' ? row['toFailure'] : null;
  return { id: newId(), ...info, done, toFailure, sets };
}

function sessionOf(row: Json): Session | null {
  const id = text(row['id']);
  const date = text(row['date']);
  const kind = kinds[text(row['kind'])];
  if (!id || !isIsoDate(date) || !kind) return null;
  const finished = row['finished'] !== false;
  const seconds = (key: string) => {
    const value = number(row[key]);
    return value === null ? null : Math.round(value);
  };
  return {
    id: `old-${id}`,
    date,
    kind,
    title: 'Strength',
    startedAt: null,
    finishedAt: null,
    // A workout left open in the old app is over by now.
    finished: true,
    saunaMinutes: row['sauna'] === true ? Math.round(number(row['saunaMinutes']) ?? 0) : 0,
    note: text(row['note']),
    exercises: list(row['exercises'])
      .map((exercise) => exerciseOf(exercise, finished))
      .filter((exercise) => exercise !== null),
    watchSyncedAt: text(row['garminSyncedAt']) || null,
    workSeconds: seconds('workSec'),
    restSeconds: seconds('restSec'),
    rests: seconds('rests'),
  };
}

function nightOf(row: Json): Night | null {
  const date = text(row['date']);
  const start = number(row['start']);
  const end = number(row['end']);
  if (!isIsoDate(date) || start === null || end === null || end <= start) return null;
  const stages = list(row['stages']).flatMap((stage) => {
    const kind = stageKinds[text(stage['kind'])];
    const from = number(stage['start']);
    const to = number(stage['end']);
    return kind && from !== null && to !== null && to > from
      ? [{ start: from, end: to, kind }]
      : [];
  });
  return {
    date,
    start,
    end,
    offsetMinutes: number(row['offsetMinutes']) ?? 0,
    source: text(row['source']),
    stages,
  };
}

const kebab = (value: string) => value.toLowerCase().replace(/_/g, '-');

function prefsOf(settings: Json): Partial<Prefs> {
  const targets = object(settings['targets']);
  const target = (key: string, fallback: number) => number(targets[key]) ?? fallback;
  const amounts = <K extends string>(value: unknown, known: object) =>
    list(value).flatMap((row) => {
      const kind = kebab(text(row['kind']));
      return kind in known ? [{ kind: kind as K, amount: number(row['amount']) ?? 1 }] : [];
    });
  const rings: Ring[] = amounts<RingKind>(settings['dailyRings'], ringKinds);
  const goals: Goal[] = amounts<GoalKind>(settings['weeklyGoals'], goalKinds);
  return {
    targets: {
      easySwimMeters: target('easySwimMeters', defaultTargets.easySwimMeters),
      easySwimMaxHr: target('easySwimMaxAvgHr', defaultTargets.easySwimMaxHr),
      runMinMinutes: target('runMinMinutes', defaultTargets.runMinMinutes),
      runMaxMinutes: target('runMaxMinutes', defaultTargets.runMaxMinutes),
      runHrLow: target('runHrLow', defaultTargets.runHrLow),
      runHrHigh: target('runHrHigh', defaultTargets.runHrHigh),
      runHrCeiling: target('runHrCeiling', defaultTargets.runHrCeiling),
      weightGoalKg: number(targets['weightGoalKg']),
      sleepHours: defaultTargets.sleepHours,
    },
    ...(rings.length > 0 ? { rings } : {}),
    ...(goals.length > 0 ? { goals } : {}),
    ...(typeof settings['warmups'] === 'boolean' ? { warmups: settings['warmups'] } : {}),
  };
}

export function readOldBackup(file: string): OldBackup {
  let data: Json;
  try {
    data = object(JSON.parse(file));
  } catch {
    throw new NotAnOldBackupError();
  }
  // Defaults are left out of the file, so only the data itself can be asked for.
  const known = ['settings', 'activities', 'strength', 'weights', 'wellness', 'weekPlans'];
  if (!known.some((key) => key in data) || 'tables' in data) throw new NotAnOldBackupError();

  const settings = object(data['settings']);
  const plans = new Map<string, PlanDay[]>();
  const usual = planDays(settings['plan']);
  if (usual.length > 0) plans.set('default', usual);
  for (const [monday, days] of Object.entries(object(data['weekPlans']))) {
    const plan = planDays(days);
    if (isIsoDate(monday) && plan.length > 0) plans.set(monday, plan);
  }
  const notes = (key: string, kind: 'week' | 'day') =>
    Object.entries(object(data[key])).flatMap(([date, note]) =>
      isIsoDate(date) && text(note) ? [{ kind, date, text: text(note) }] : [],
    );
  const backup: OldBackup = {
    prefs: prefsOf(settings),
    plans,
    activities: parseActivities(data['activities']).activities,
    sessions: list(data['strength'])
      .map(sessionOf)
      .filter((session) => session !== null),
    weights: list(data['weights']).flatMap((row): Weight[] => {
      const date = text(row['date']);
      const kg = number(row['kg']);
      return isIsoDate(date) && kg !== null && kg > 0
        ? [{ date, kg, source: sources[text(row['source'])] ?? 'manual' }]
        : [];
    }),
    wellness: list(data['wellness']).flatMap((row): Wellness[] => {
      const date = text(row['id']);
      if (!isIsoDate(date)) return [];
      return [
        {
          date,
          hrv: number(row['hrv']),
          restingHr: number(row['restingHR']),
          sleepSeconds: number(row['sleepSecs']),
          sleepScore: number(row['sleepScore']),
          sleepingHr: number(row['avgSleepingHR']),
          steps: number(row['steps']),
          respiration: number(row['respiration']),
          oxygen: number(row['spO2']),
          stress: number(row['stress']),
        },
      ];
    }),
    nights: list(data['sleep'])
      .map(nightOf)
      .filter((night) => night !== null),
    intensity: list(data['intensity']).flatMap((row): IntensityDay[] => {
      const date = text(row['date']);
      if (!isIsoDate(date)) return [];
      return [
        {
          date,
          moderate: Math.round(number(row['moderate']) ?? 0),
          vigorous: Math.round(number(row['vigorous']) ?? 0),
          inWorkouts: Math.round(number(row['inWorkouts']) ?? 0),
        },
      ];
    }),
    doneByHand: dates(data['manualDone']),
    deloadWeeks: dates(data['deloadWeeks']),
    coach: [...notes('coach', 'week'), ...notes('coachDays', 'day')],
  };
  const rows =
    backup.activities.length + backup.sessions.length + backup.weights.length + backup.plans.size;
  if (rows === 0) throw new NotAnOldBackupError();
  return backup;
}
