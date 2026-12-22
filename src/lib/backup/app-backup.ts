// The all-apps backup file: every table the shell lists, as rows. Pure — the tables are described
// by their Drizzle definitions, so a column added to a schema is in the next backup by itself.
// Built and read by ./db.ts, tested in app-backup.test.ts.

import { getTableColumns, getTableName, type Table } from 'drizzle-orm';

import { sha256 } from '@/utils/sha256';

export const appBackupApp = 'hive-backup';
/**
 * Bumped when the file's shape changes; a newer file is refused by an older app.
 * 1: `tables`, later with a `checksum` of them. 2: adds `schema` and `outbox`, and the checksum
 * covers the whole file.
 */
export const appBackupVersion = 2;

type Row = Record<string, unknown>;

/** What was still on its way between apps when the backup was made (ADR 0003). */
export type OutboxBackup = {
  /** Consumers that had started reading. The others still have to ask the user first. */
  registered: string[];
  /** Events they had not handled yet, oldest first. */
  pending: { type: string; version: number; payload: unknown; createdAt: number }[];
};

export type AppBackup = {
  app: typeof appBackupApp;
  version: number;
  exportedAt: string;
  /** The database schema the rows come from (`schemaVersion()`); files of version 1 have none. */
  schema?: number;
  /** Rows by table name (`habits_habits`). Column keys are the Drizzle property names. */
  tables: Record<string, Row[]>;
  /** Files of version 1 have none. */
  outbox?: OutboxBackup;
};

/** SHA-256 of a text as lowercase hex, by the phone's own (fast) code. */
export type Digest = (text: string) => Promise<string>;

export type AppBackupResult = { ok: true; backup: AppBackup } | { ok: false; reason: string };

type ParseOptions = {
  /** The schema this app's database has: a file from a later one is refused. */
  schema?: number;
  /** Tables every real backup has, however old: a file without one is cut down and refused. */
  required?: readonly string[];
};

const isRecord = (value: unknown): value is Row =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const refused = (reason: string) => ({ ok: false, reason }) as const;
const notABackup = refused('This file is not a Hive backup.');
const damaged = refused('This backup is damaged and was not imported.');
const incomplete = refused('This backup is incomplete and was not imported.');
const newer = refused('This backup is from a newer version of Hive. Update the app first.');

/** The kinds of column a backup can hold; backup-tables.test.ts checks every listed table's. */
export const backupColumnTypes: readonly string[] = ['boolean', 'number', 'string', 'date', 'json'];

function fitsColumn(
  value: unknown,
  column: { dataType: string; notNull: boolean; enumValues?: readonly string[] },
): boolean {
  if (value === null || value === undefined) return !column.notNull;
  if (column.enumValues && column.enumValues.length > 0) {
    return typeof value === 'string' && column.enumValues.includes(value);
  }
  if (column.dataType === 'boolean') return typeof value === 'boolean';
  if (column.dataType === 'number') return typeof value === 'number' && Number.isFinite(value);
  if (column.dataType === 'string') return typeof value === 'string';
  // A date column holds a Date in the app and an ISO string in the file.
  if (column.dataType === 'date') {
    return typeof value === 'string' && !Number.isNaN(new Date(value).getTime());
  }
  return column.dataType === 'json';
}

/** Whether `row` has every column of `table` with a value of the right kind (and nothing else). */
function fitsTable(row: unknown, table: Table): row is Row {
  if (!isRecord(row)) return false;
  const columns = getTableColumns(table);
  const keys = Object.keys(columns);
  return (
    Object.keys(row).every((key) => Object.hasOwn(columns, key)) &&
    keys.every((key) => {
      const column = columns[key];
      // A column the file leaves out is fine when the table has a default or allows null.
      return (
        column !== undefined &&
        (Object.hasOwn(row, key)
          ? fitsColumn(row[key], column)
          : !column.notNull || column.hasDefault)
      );
    })
  );
}

/** `row` as Drizzle takes it: the ISO strings of date columns become dates again. */
function revived(row: Row, dateKeys: readonly string[]): Row {
  if (dateKeys.length === 0) return row;
  const copy = { ...row };
  for (const key of dateKeys) {
    const value = copy[key];
    if (typeof value === 'string') copy[key] = new Date(value);
  }
  return copy;
}

/** One backup, made now. `rows` is keyed by table name. */
export function buildAppBackup(
  rows: Record<string, Row[]>,
  now: Date,
  extra: Pick<AppBackup, 'schema' | 'outbox'> = {},
): AppBackup {
  return {
    app: appBackupApp,
    version: appBackupVersion,
    exportedAt: now.toISOString(),
    ...extra,
    tables: rows,
  };
}

const checksumKey = ',"checksum":"';

/**
 * The file's text: the backup as JSON (written once, it can be many megabytes) with the SHA-256 of
 * that JSON added as its last field. `digest` is the phone's native one; if it fails, the slower
 * JavaScript one does the work.
 */
export async function appBackupText(backup: AppBackup, digest: Digest): Promise<string> {
  const json = JSON.stringify(backup);
  const checksum = await digest(json).catch(() => sha256(json));
  return `${json.slice(0, -1)}${checksumKey}${checksum}"}`;
}

/** Whether a file was written to its end: the checksum is the last thing in it. */
export const isWholeBackupText = (text: string) =>
  /"checksum":"[0-9a-f]{64}"\}\s*$/.test(text.slice(-200));

/** The file as JSON, when it is a backup this app can judge at all. */
function readFile(
  text: string,
  schema: number | undefined,
): { ok: true; data: Row; covered: string | null } | { ok: false; reason: string } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return notABackup;
  }
  if (!isRecord(data) || data.app !== appBackupApp || typeof data.version !== 'number') {
    return notABackup;
  }
  if (data.version > appBackupVersion) return newer;
  if (schema !== undefined && typeof data.schema === 'number' && data.schema > schema) return newer;
  return { ok: true, data, covered: checkedText(text, data) };
}

/** The text a file's checksum was made of; null for a file from before checksums. */
function checkedText(text: string, data: Row): string | null {
  if (data.version === 1) {
    return data.checksum === undefined ? null : JSON.stringify(data.tables);
  }
  const at = text.lastIndexOf(checksumKey);
  // Files are read exactly as written. One that was re-formatted on the way is put back together.
  if (at >= 0 && text.slice(at).trimEnd() === `${checksumKey}${String(data.checksum)}"}`) {
    return `${text.slice(0, at)}}`;
  }
  const { checksum: _checksum, ...rest } = data;
  return JSON.stringify(rest);
}

function isOutbox(value: unknown): value is OutboxBackup {
  return (
    isRecord(value) &&
    Array.isArray(value.registered) &&
    value.registered.every((name) => typeof name === 'string') &&
    Array.isArray(value.pending) &&
    value.pending.every(
      (event) =>
        isRecord(event) &&
        typeof event.type === 'string' &&
        typeof event.version === 'number' &&
        typeof event.createdAt === 'number' &&
        isRecord(event.payload),
    )
  );
}

/** The rows checked against the tables this app has, once the file itself is known to be whole. */
function readTables(
  data: Row,
  tables: readonly Table[],
  { required = [] }: ParseOptions,
): AppBackupResult {
  const stored = data.tables;
  if (!isRecord(stored)) return damaged;
  const known = new Set(tables.map((table) => getTableName(table)));
  // Data this app has no place for would be lost without a word.
  if (Object.keys(stored).some((name) => !known.has(name))) return newer;
  // Restoring a file without its tables would empty them.
  if (Object.keys(stored).length === 0) return incomplete;
  if (required.some((name) => !Object.hasOwn(stored, name))) return incomplete;
  if (data.outbox !== undefined && !isOutbox(data.outbox)) return damaged;

  const checked: Record<string, Row[]> = {};
  for (const table of tables) {
    const name = getTableName(table);
    const rows = stored[name] ?? [];
    if (!Array.isArray(rows) || !rows.every((row) => fitsTable(row, table))) return damaged;
    const dateKeys = Object.entries(getTableColumns(table))
      .filter(([, column]) => column.dataType === 'date')
      .map(([key]) => key);
    checked[name] = rows.map((row) => revived(row, dateKeys));
  }
  return {
    ok: true,
    backup: {
      app: appBackupApp,
      version: Number(data.version),
      exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : '',
      ...(typeof data.schema === 'number' ? { schema: data.schema } : {}),
      ...(isOutbox(data.outbox) ? { outbox: data.outbox } : {}),
      tables: checked,
    },
  };
}

/**
 * Reads a backup file's text against the tables this app has. Anything that is not a whole backup
 * this app understands is refused before a single row is replaced. A table that did not exist yet
 * when the file was made is left empty.
 */
export function parseAppBackup(
  text: string,
  tables: readonly Table[],
  options: ParseOptions = {},
): AppBackupResult {
  const file = readFile(text, options.schema);
  if (!file.ok) return file;
  if (file.covered !== null && sha256(file.covered) !== file.data.checksum) return damaged;
  return readTables(file.data, tables, options);
}

/** `parseAppBackup` with the phone's native SHA-256: the slow part of reading a large file. */
export async function openAppBackup(
  text: string,
  tables: readonly Table[],
  digest: Digest,
  options: ParseOptions = {},
): Promise<AppBackupResult> {
  const file = readFile(text, options.schema);
  if (!file.ok) return file;
  const { covered } = file;
  if (covered !== null) {
    const checksum = await digest(covered).catch(() => sha256(covered));
    if (checksum !== file.data.checksum) return damaged;
  }
  return readTables(file.data, tables, options);
}

/** How many rows a backup holds, to tell an empty one apart before it replaces everything. */
export const backupRowCount = (backup: AppBackup): number =>
  Object.values(backup.tables).reduce((sum, rows) => sum + rows.length, 0);

const pad = (n: number) => String(n).padStart(2, '0');

const dayOf = (now: Date) =>
  `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

/** The file name of a backup made on `now`, to the second: hive-backup-2026-11-05-090700.json. */
export const appBackupFileName = (now: Date) =>
  `hive-backup-${dayOf(now)}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.json`;

// Backups made before the time was in the name have the day only.
const fileName = /^hive-backup-(\d{4}-\d{2}-\d{2})(?:-(\d{6}))?\.json$/;
// Left by a version that wrote `.tmp` first; Android may have added the extension again.
const leftover = /^hive-backup-(\d{4}-\d{2}-\d{2})\.json\.tmp(?:\.json)?$/;

/** Whether a file in the backup folder is one of ours. */
export const isAppBackupFileName = (name: string) => fileName.test(name);

/** Whether a file is a backup (or what a failed one left) of the same day as `now`. */
export const isSameDayBackup = (name: string, now: Date) =>
  (fileName.exec(name) ?? leftover.exec(name))?.[1] === dayOf(now);

/** Our backups among the folder's file names, the newest first. */
export function appBackupNamesNewestFirst(names: readonly string[]): string[] {
  const madeAt = (name: string) => {
    const match = fileName.exec(name);
    return `${match?.[1] ?? ''}-${match?.[2] ?? '000000'}`;
  };
  return names
    .filter(isAppBackupFileName)
    .sort((a, b) => (madeAt(a) < madeAt(b) ? 1 : madeAt(a) > madeAt(b) ? -1 : 0));
}

/** A backup is worth a reminder once it is this old. */
const OLD_BACKUP_DAYS = 30;

/** Whether the last backup (an ISO time, null = never) is missing or too old to rely on. */
export function isBackupOld(lastBackup: string | null, now: Date): boolean {
  const at = lastBackup === null ? Number.NaN : new Date(lastBackup).getTime();
  return Number.isNaN(at) || now.getTime() - at > OLD_BACKUP_DAYS * 24 * 60 * 60 * 1000;
}
