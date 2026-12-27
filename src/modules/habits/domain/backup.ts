// Pure Habits logic: the backup file. Built from the tables, checked before anything is replaced.
// Tested in backup.test.ts.

import { isIsoDate } from '@/utils/iso-date';
import { parseTime } from '@/utils/time';

import {
  aggregations,
  type habitsCompletions,
  type habitsHabits,
  type habitsMood,
  type habitsReminders,
  type habitsTodos,
  scheduleTypes,
  timesOfDay,
} from '../data/schema';

export const backupApp = 'hive-habits';
/**
 * Bumped when the file's shape changes; a newer file is refused by an older app. 2: outcomes and
 * skipped days on completions, a reminder time on habits (an app of version 1 would count a skipped
 * day as done).
 */
export const backupVersion = 2;
/** Larger than years of data make: refused before it can run the phone out of memory. */
export const maxBackupBytes = 20 * 1024 * 1024;

type Row = Record<string, unknown>;

export type Backup = {
  app: typeof backupApp;
  version: number;
  exportedAt: string;
  habits: (typeof habitsHabits.$inferSelect)[];
  completions: (typeof habitsCompletions.$inferSelect)[];
  todos: (typeof habitsTodos.$inferSelect)[];
  mood: (typeof habitsMood.$inferSelect)[];
  reminders: (typeof habitsReminders.$inferSelect)[];
};

// What each column must be; `?` allows null. A list of values is an enum, `date` a real calendar day
// (`YYYY-MM-DD`), `time` an `HH:MM`, `instant` an ISO timestamp.
type Kind =
  | 'string'
  | 'number'
  | 'boolean'
  | 'date'
  | 'instant'
  | 'string?'
  | 'number?'
  | 'boolean?'
  | 'date?'
  | 'time?'
  | 'instant?'
  | readonly string[];
type Spec = Record<string, Kind>;

const part = timesOfDay;
const specs: Record<Exclude<keyof Backup, 'app' | 'version' | 'exportedAt'>, Spec> = {
  habits: {
    id: 'string',
    name: 'string',
    emoji: 'string',
    timeOfDay: part,
    position: 'number',
    createdAt: 'date',
    archivedAt: 'date?',
    color: 'string?',
    scheduleType: scheduleTypes,
    scheduleDays: 'string?',
    scheduleTimes: 'number?',
    unit: 'string?',
    target: 'number?',
    aggregation: aggregations,
    quit: 'boolean',
    reminderTime: 'time?',
  },
  completions: {
    habitId: 'string',
    date: 'date',
    amount: 'number?',
    done: 'boolean?',
    skipped: 'boolean',
  },
  todos: {
    id: 'string',
    title: 'string',
    date: 'date',
    timeOfDay: part,
    done: 'boolean',
    doneAt: 'instant?',
    priority: 'boolean',
    position: 'number',
    createdAt: 'date',
  },
  mood: {
    date: 'date',
    mood: 'number',
    motivation: 'number',
    note: 'string?',
    updatedAt: 'instant',
  },
  reminders: { timeOfDay: part, enabled: 'boolean', hour: 'number', minute: 'number' },
};

/** Columns a version 1 file does not have yet, with what their absence means. */
const defaults: Partial<Record<keyof typeof specs, Row>> = {
  habits: { reminderTime: null },
  completions: { done: null, skipped: false },
};

/** Whole-number columns that only make sense within a range (inclusive). */
const ranges: Partial<Record<keyof typeof specs, Record<string, [number, number]>>> = {
  reminders: { hour: [0, 23], minute: [0, 59] },
  mood: { mood: [1, 5], motivation: [1, 5] },
};

/** Each table's primary key: two rows with the same key would fail the import halfway. */
const primaryKeys: Record<keyof typeof specs, string[]> = {
  habits: ['id'],
  completions: ['habitId', 'date'],
  todos: ['id'],
  mood: ['date'],
  reminders: ['timeOfDay'],
};

const unique = (keys: unknown[][]) =>
  new Set(keys.map((key) => JSON.stringify(key))).size === keys.length;

const isRecord = (value: unknown): value is Row =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function fits(value: unknown, kind: Kind): boolean {
  if (typeof kind !== 'string') return typeof value === 'string' && kind.includes(value);
  if (kind.endsWith('?') && value === null) return true;
  switch (kind.replace('?', '')) {
    case 'date':
      return typeof value === 'string' && isIsoDate(value);
    case 'time':
      return typeof value === 'string' && parseTime(value) !== null;
    case 'instant':
      return typeof value === 'string' && !Number.isNaN(Date.parse(value));
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    default:
      return typeof value === kind.replace('?', '');
  }
}

const fitsRow = (row: unknown, spec: Spec) =>
  isRecord(row) && Object.entries(spec).every(([column, kind]) => fits(row[column], kind));

/** Writes the tables out as one file. */
export function buildBackup(tables: Pick<Backup, keyof typeof specs>, now: Date): Backup {
  return { app: backupApp, version: backupVersion, exportedAt: now.toISOString(), ...tables };
}

/** Why a file over `maxBackupBytes` is refused. */
export const tooLarge = 'This file is too large to be a Habits backup.';

export class BackupTooLargeError extends Error {
  constructor() {
    super(tooLarge);
    this.name = 'BackupTooLargeError';
  }
}

export type BackupResult = { ok: true; backup: Backup } | { ok: false; reason: string };

/** Reads a backup file's text. Anything that is not a whole, current backup is refused. */
export function parseBackup(text: string): BackupResult {
  if (text.length > maxBackupBytes) return { ok: false, reason: tooLarge };
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'This file is not a Hive backup.' };
  }
  if (
    !isRecord(data) ||
    data.app !== backupApp ||
    typeof data.version !== 'number' ||
    !Number.isInteger(data.version) ||
    data.version < 1
  ) {
    return { ok: false, reason: 'This file is not a Hive backup.' };
  }
  if (data.version > backupVersion) {
    return {
      ok: false,
      reason: 'This backup is from a newer version of Hive. Update the app first.',
    };
  }
  const tables: Partial<Record<keyof typeof specs, Row[]>> = {};
  for (const [name, spec] of Object.entries(specs) as [keyof typeof specs, Spec][]) {
    const stored = data[name];
    const rows: unknown = Array.isArray(stored)
      ? stored.map((row: unknown) => (isRecord(row) ? { ...defaults[name], ...row } : row))
      : stored;
    if (!Array.isArray(rows) || !rows.every((row) => fitsRow(row, spec))) {
      return { ok: false, reason: 'This backup is damaged and was not imported.' };
    }
    tables[name] = rows;
  }
  const habitIds = new Set((tables.habits ?? []).map((row) => row.id));
  if (
    !(tables.completions ?? []).every((row) => habitIds.has(row.habitId)) ||
    !Object.entries(ranges).every(([name, columns]) =>
      (tables[name as keyof typeof specs] ?? []).every((row) =>
        Object.entries(columns).every(([column, [min, max]]) => {
          const value = row[column];
          return (
            typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
          );
        }),
      ),
    ) ||
    !Object.entries(primaryKeys).every(([name, columns]) =>
      unique((tables[name as keyof typeof specs] ?? []).map((row) => columns.map((c) => row[c]))),
    )
  ) {
    return { ok: false, reason: 'This backup is damaged and was not imported.' };
  }
  // Every column was checked against `specs`, which mirrors the tables.
  return {
    ok: true,
    backup: {
      app: backupApp,
      version: data.version,
      exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : '',
      ...(tables as Pick<Backup, keyof typeof specs>),
    },
  };
}

/** The file name of a backup made on `now`: hive-habits-2026-11-03.json. */
export const backupFileName = (now: Date) =>
  `hive-habits-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}.json`;
