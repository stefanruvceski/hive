// Every table of the database is in the backup or left out on purpose, and a full Hive comes back
// from a file as it was: every row, every column.
import { getTableColumns, getTableName, sql } from 'drizzle-orm';
import type { SQLiteTable } from 'drizzle-orm/sqlite-core';

import { appBackupText, openAppBackup } from '@/lib/backup/app-backup';
import { readAppBackup, replaceFromBackup } from '@/lib/backup/db';
import { getDb, withoutForeignKeys } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';
import { sha256 } from '@/utils/sha256';

import { backupTables, tablesInEveryBackup } from './backup-tables';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));

/** Why each is left out: backup-tables.ts. */
const leftOut = [
  'core_error_log',
  'core_event_cursor',
  'core_event_failures',
  'core_events',
  'feeder_overrides',
  'feeder_status',
  'health_syncs',
  'health_timers',
  'home_app_usage',
  'settings',
];

const ROWS = 3;

/** Something other than the default in every column, different in each row. */
function filled(table: SQLiteTable, row: number): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(getTableColumns(table)).map(([key, column]) => {
      const choices = column.enumValues;
      if (choices && choices.length > 0) return [key, choices[row % choices.length]];
      if (column.dataType === 'boolean') return [key, true];
      if (column.dataType === 'number') {
        return [key, column.getSQLType() === 'real' ? row + 1.25 : row + 1];
      }
      if (column.dataType === 'json') return [key, { nested: [row, 'ć', null] }];
      return [key, `${key} ${row} „ž“ 'x'`];
    }),
  );
}

it('has every table of the database, or a reason not to', async () => {
  const db = await openTestDatabase();
  const inDatabase = db
    .all<{ name: string }>(sql`SELECT name FROM sqlite_master WHERE type = 'table'`)
    .map(({ name }) => name)
    // SQLite's own, and Drizzle's list of migrations.
    .filter((name) => !name.startsWith('sqlite_') && !name.startsWith('__'));
  const known = [...backupTables.map((table) => getTableName(table)), ...leftOut];
  expect(inDatabase.sort()).toEqual(known.sort());
});

it('brings back every row and column of every app from the file', async () => {
  const db = await openTestDatabase();
  withoutForeignKeys(() => {
    for (const table of backupTables as readonly SQLiteTable[]) {
      db.delete(table).run();
      for (let row = 0; row < ROWS; row += 1) db.insert(table).values(filled(table, row)).run();
    }
  });
  const before = readAppBackup(backupTables).tables;
  for (const table of backupTables) expect(before[getTableName(table)]).toHaveLength(ROWS);

  const digest = async (text: string) => sha256(text);
  const text = await appBackupText(readAppBackup(backupTables), digest);
  await openTestDatabase();
  const read = await openAppBackup(text, backupTables, digest, { required: tablesInEveryBackup });
  if (!read.ok) throw new Error(read.reason);
  replaceFromBackup(backupTables, read.backup);

  expect(readAppBackup(backupTables).tables).toEqual(before);
  expect(
    getDb().get<{ on: number }>(sql`SELECT foreign_keys AS "on" FROM pragma_foreign_keys`).on,
  ).toBe(1);
});
