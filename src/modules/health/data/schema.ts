import { index, integer, primaryKey, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import type { ClockState } from '../domain/clock';
import { type ActivityDetails, dayKinds, type SleepStage, weightSources } from '../domain/types';

// Health tables. Every table name starts with `health_` so modules never collide in hive.db.
// After changing this file run `pnpm db:generate` and commit the new migration (07 §8).
// Days are local ISO dates (`YYYY-MM-DD`), moments ISO timestamps. Keys and tokens are never here:
// they live in the phone's keychain (secrets.ts).

/** What the user set, one row per key of `Prefs`; no row = the default. */
export const healthPrefs = sqliteTable('health_prefs', {
  key: text('key').primaryKey(),
  value: text('value', { mode: 'json' }).$type<unknown>().notNull(),
});

/** The plan: `week` is `default`, or the Monday of a week that has its own. */
export const healthPlanDays = sqliteTable(
  'health_plan_days',
  {
    week: text('week').notNull(),
    /** 1 = Monday … 7 = Sunday. */
    weekday: integer('weekday').notNull(),
    kind: text('kind', { enum: dayKinds }).notNull(),
    title: text('title').notNull(),
    /** `HH:MM` */
    time: text('time').notNull(),
    sauna: integer('sauna', { mode: 'boolean' }).notNull().default(false),
    note: text('note').notNull().default(''),
  },
  (table) => [primaryKey({ columns: [table.week, table.weekday] })],
);

/**
 * New exercises for a kind of strength day (Claude's), from a day on. They hold until a workout of
 * that kind is logged after them; without rows a workout starts with last time's exercises.
 */
export const healthWorkoutExercises = sqliteTable(
  'health_workout_exercises',
  {
    startsOn: text('starts_on').notNull(),
    kind: text('kind', { enum: dayKinds }).notNull(),
    position: integer('position').notNull(),
    /** An exercise of the library or of `health_custom_exercises`. */
    exerciseId: text('exercise_id').notNull(),
    sets: integer('sets').notNull(),
    /** Seconds for a timed exercise. */
    reps: integer('reps').notNull(),
    /** Null = the app picks it from what was lifted before. */
    kg: real('kg'),
    /** The moment they were saved: a workout started before it does not replace them. */
    savedAt: text('saved_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.startsOn, table.kind, table.position] })],
);

export const markKinds = ['done', 'deload', 'news', 'weight-deleted'] as const;

/**
 * Small facts: a day checked off by hand, a lighter week (its Monday), news already dismissed, a
 * weight the user deleted, which a service would otherwise bring back.
 */
export const healthMarks = sqliteTable(
  'health_marks',
  {
    kind: text('kind', { enum: markKinds }).notNull(),
    /** The day, the Monday, the news id, or a day and its weight (domain/deleted-weight.ts). */
    key: text('key').notNull(),
    /** The day it was marked, so old news can be cleared out. */
    date: text('date').notNull(),
  },
  (table) => [primaryKey({ columns: [table.kind, table.key] })],
);

/** Workouts the watch recorded, from intervals.icu. */
export const healthActivities = sqliteTable(
  'health_activities',
  {
    id: text('id').primaryKey(),
    date: text('date').notNull(),
    /** `HH:MM`; empty when unknown. */
    time: text('time').notNull(),
    type: text('type').notNull(),
    name: text('name').notNull(),
    seconds: real('seconds').notNull(),
    elapsedSeconds: real('elapsed_seconds').notNull(),
    meters: real('meters').notNull(),
    averageHr: real('average_hr'),
    maxHr: real('max_hr'),
    load: real('load'),
    details: text('details', { mode: 'json' }).$type<ActivityDetails>().notNull(),
  },
  (table) => [index('health_activities_date').on(table.date)],
);

/** Strength workouts logged on the phone. */
export const healthSessions = sqliteTable(
  'health_sessions',
  {
    id: text('id').primaryKey(),
    date: text('date').notNull(),
    kind: text('kind', { enum: dayKinds }).notNull(),
    title: text('title').notNull(),
    startedAt: text('started_at'),
    finishedAt: text('finished_at'),
    finished: integer('finished', { mode: 'boolean' }).notNull().default(false),
    saunaMinutes: integer('sauna_minutes').notNull().default(0),
    note: text('note').notNull().default(''),
    watchSyncedAt: text('watch_synced_at'),
    workSeconds: integer('work_seconds'),
    restSeconds: integer('rest_seconds'),
    rests: integer('rests'),
    /** Written to Health Connect. */
    sharedAt: text('shared_at'),
  },
  (table) => [index('health_sessions_date').on(table.date)],
);

export const healthSessionExercises = sqliteTable(
  'health_session_exercises',
  {
    id: text('id').primaryKey(),
    sessionId: text('session_id')
      .notNull()
      .references(() => healthSessions.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    /** An exercise of the library or of `health_custom_exercises`; null for an unknown old name. */
    exerciseId: text('exercise_id'),
    /** As it was called then. */
    name: text('name').notNull(),
    perSide: integer('per_side', { mode: 'boolean' }).notNull().default(false),
    timed: integer('timed', { mode: 'boolean' }).notNull().default(false),
    weights: integer('weights').notNull().default(1),
    done: integer('done', { mode: 'boolean' }).notNull().default(false),
    toFailure: integer('to_failure', { mode: 'boolean' }),
  },
  (table) => [index('health_session_exercises_session').on(table.sessionId)],
);

export const healthSets = sqliteTable(
  'health_sets',
  {
    exerciseRowId: text('exercise_row_id')
      .notNull()
      .references(() => healthSessionExercises.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    /** Of one weight. */
    kg: real('kg').notNull(),
    /** Seconds for a timed exercise. */
    reps: integer('reps').notNull(),
    done: integer('done', { mode: 'boolean' }).notNull().default(false),
    warmup: integer('warmup', { mode: 'boolean' }).notNull().default(false),
  },
  (table) => [primaryKey({ columns: [table.exerciseRowId, table.position] })],
);

/** The user's own exercises. */
export const healthCustomExercises = sqliteTable('health_custom_exercises', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  equipment: text('equipment').notNull(),
  weights: integer('weights').notNull().default(1),
  perSide: integer('per_side', { mode: 'boolean' }).notNull().default(false),
  timed: integer('timed', { mode: 'boolean' }).notNull().default(false),
  muscles: text('muscles', { mode: 'json' }).$type<string[]>().notNull(),
  note: text('note').notNull().default(''),
  /** The library exercise whose movement is shown for it. */
  looksLike: text('looks_like'),
  archivedAt: text('archived_at'),
});

/** One weight a day; what the user typed wins over what the watch sent. */
export const healthWeights = sqliteTable('health_weights', {
  date: text('date').primaryKey(),
  kg: real('kg').notNull(),
  source: text('source', { enum: weightSources }).notNull(),
});

export const healthWellness = sqliteTable('health_wellness', {
  date: text('date').primaryKey(),
  hrv: real('hrv'),
  restingHr: real('resting_hr'),
  sleepSeconds: real('sleep_seconds'),
  sleepScore: real('sleep_score'),
  sleepingHr: real('sleeping_hr'),
  steps: real('steps'),
  respiration: real('respiration'),
  oxygen: real('oxygen'),
  stress: real('stress'),
});

/** Nights with sleep stages, from Health Connect. Times are epoch seconds. */
export const healthNights = sqliteTable('health_nights', {
  date: text('date').primaryKey(),
  start: integer('start').notNull(),
  end: integer('end').notNull(),
  offsetMinutes: integer('offset_minutes').notNull(),
  source: text('source').notNull(),
  stages: text('stages', { mode: 'json' }).$type<SleepStage[]>().notNull(),
});

/** Garmin's intensity minutes. */
export const healthIntensity = sqliteTable('health_intensity', {
  date: text('date').primaryKey(),
  moderate: integer('moderate').notNull(),
  vigorous: integer('vigorous').notNull(),
  inWorkouts: integer('in_workouts').notNull(),
});

export const coachKinds = ['week', 'day'] as const;

/** What the coach wrote about a week (its Monday) or a day. */
export const healthCoachNotes = sqliteTable(
  'health_coach_notes',
  {
    kind: text('kind', { enum: coachKinds }).notNull(),
    date: text('date').notNull(),
    text: text('text').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.kind, table.date] })],
);

/**
 * A ready workout against the clock that is going on, written at every step, so it survives when the
 * phone closes the app. Gone once it is saved, ended or left.
 */
export const healthTimers = sqliteTable('health_timers', {
  /** The ready workout. */
  workoutId: text('workout_id').primaryKey(),
  /** The bell of each station. */
  kg: text('kg', { mode: 'json' }).$type<readonly number[]>().notNull(),
  clock: text('clock', { mode: 'json' }).$type<ClockState>().notNull(),
  startedAt: text('started_at').notNull(),
  savedAt: text('saved_at').notNull(),
});

/** When each source was last read. */
export const healthSyncs = sqliteTable('health_syncs', {
  source: text('source').primaryKey(),
  syncedAt: text('synced_at').notNull(),
});
