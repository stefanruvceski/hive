import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import type { SettingsRow } from '../domain/settings';

// Feeder tables. Every table name starts with `feeder_` so modules never collide in hive.db.
// After changing this file run `pnpm db:generate` and commit the new migration (07 §8).
// Moments are ISO timestamps, days local ISO dates. A plan is the feeder's own base64 text
// (domain/meal-plan.ts). The Tuya login, device ID and home ID are never here: they live in the
// phone's keychain (secrets.ts).

/**
 * What the feeder said last, one row, for Home and for a phone without a connection. About this
 * phone and this moment, so it is not in the backup.
 */
export const feederStatus = sqliteTable('feeder_status', {
  /** Always 1. */
  id: integer('id').primaryKey(),
  name: text('name').notNull(),
  productId: text('product_id').notNull(),
  online: integer('online', { mode: 'boolean' }).notNull(),
  /** `standby`, `feeding` or a word of a newer feeder; null when it did not say. */
  activity: text('activity'),
  /** Portions of the last feeding it reported. */
  report: integer('report'),
  /** The last amount sent by hand, from any app. */
  lastManual: integer('last_manual'),
  /** Null when the answer had none or one Hive can't read; never the same as no meals. */
  plan: text('plan'),
  /** The most portions in one feeding, from the feeder's specification. */
  maxPortions: integer('max_portions').notNull(),
  readAt: text('read_at').notNull(),
  /** The login stopped working after this was read. */
  signIn: integer('sign_in', { mode: 'boolean' }).notNull().default(false),
  /** When Hive last checked while it was closed; null when it never did. */
  backgroundAt: text('background_at'),
});

/** What the user set, one row per key of `Settings`; no row = the default. */
export const feederPrefs = sqliteTable('feeder_prefs', {
  key: text('key').primaryKey(),
  value: text('value', { mode: 'json' }).$type<SettingsRow['value']>().notNull(),
});

export const logKinds = ['feed', 'plan', 'report', 'reset'] as const;
/**
 * `sent`: Tuya took it. `reported`: the feeder shows it. `unknown`: it was sent and no answer came,
 * or the feeder has not confirmed it. `failed`: nothing was changed.
 */
export const logResults = ['sent', 'reported', 'unknown', 'failed'] as const;

/** What Hive sent and what it saw; kept for a year. */
export const feederLog = sqliteTable(
  'feeder_log',
  {
    id: text('id').primaryKey(),
    at: text('at').notNull(),
    kind: text('kind', { enum: logKinds }).notNull(),
    result: text('result', { enum: logResults }).notNull(),
    portions: integer('portions'),
    /** What was changed, in words: "Added 07:30". */
    note: text('note').notNull(),
    /** The plans before and after a change: Undo and "restore" send the first one. */
    planBefore: text('plan_before'),
    planAfter: text('plan_after'),
    /** The plan before had a one-day change in it, so it must not come back for good. */
    oneDay: integer('one_day', { mode: 'boolean' }).notNull().default(false),
  },
  (table) => [index('feeder_log_at_idx').on(table.at)],
);

/** A schedule with a name ("Diet"); applying it sends the whole plan. */
export const feederPresets = sqliteTable('feeder_presets', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  plan: text('plan').notNull(),
  /** The day bits of a plan mean something only for the product they were made for. */
  productId: text('product_id').notNull(),
  createdAt: text('created_at').notNull(),
});

export const overrideKinds = ['skip', 'portions', 'extra'] as const;

/**
 * A change for one day that has to be put back once its time has passed. It describes the feeder at
 * this moment, so it is not in the backup.
 */
export const feederOverrides = sqliteTable('feeder_overrides', {
  id: text('id').primaryKey(),
  kind: text('kind', { enum: overrideKinds }).notNull(),
  /** The day it is for, and the meal's time (`HH:MM`): it is over after that. */
  date: text('date').notNull(),
  time: text('time').notNull(),
  /** The meal without any one-day change (one entry); null for an extra meal. */
  original: text('original'),
  /** The entry that exists for this day only (one entry); null for a skip. */
  temporary: text('temporary'),
  createdAt: text('created_at').notNull(),
});
