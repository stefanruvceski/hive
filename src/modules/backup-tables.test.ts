import { getTableName, is } from 'drizzle-orm';
import { getTableConfig, SQLiteTable } from 'drizzle-orm/sqlite-core';

import { backupColumnTypes } from '@/lib/backup/app-backup';

import { backupTables, tablesInEveryBackup } from './backup-tables';
import * as books from './books/data/schema';
import * as feeder from './feeder/data/schema';
import * as habits from './habits/data/schema';
import * as health from './health/data/schema';
import * as money from './money/data/schema';
import * as prints from './prints/data/schema';
import * as split from './split/data/schema';
import * as wallet from './wallet/data/schema';

const tablesOf = (schema: object) =>
  Object.values(schema).filter((value): value is SQLiteTable => is(value, SQLiteTable));

describe('backupTables', () => {
  it('lists every table of every module, once', () => {
    const listed: string[] = backupTables.map((table) => getTableName(table));
    expect(new Set(listed).size).toBe(listed.length);
    for (const table of [
      ...tablesOf(habits),
      // About this phone right now, not the user's data (backup-tables.ts).
      ...tablesOf(health).filter(
        (table) => table !== health.healthSyncs && table !== health.healthTimers,
      ),
      ...tablesOf(money),
      ...tablesOf(split),
      ...tablesOf(wallet),
      ...tablesOf(feeder).filter(
        (table) => table !== feeder.feederStatus && table !== feeder.feederOverrides,
      ),
      ...tablesOf(prints),
      ...tablesOf(books),
    ]) {
      expect(listed).toContain(getTableName(table));
    }
  });

  it('files parents before the tables that point at them', () => {
    const order: string[] = backupTables.map((table) => getTableName(table));
    const before = (parent: string, child: string) =>
      expect(order.indexOf(parent)).toBeLessThan(order.indexOf(child));
    before('core_businesses', 'money_entries');
    before('money_categories', 'money_entries');
    before('money_entries', 'money_items');
    before('habits_habits', 'habits_completions');
    before('health_sessions', 'health_session_exercises');
    before('health_session_exercises', 'health_sets');
    before('wallet_receipts', 'wallet_receipt_items');
    before('split_people', 'split_members');
    before('split_groups', 'split_expenses');
    before('split_expenses', 'split_payers');
    before('split_items', 'split_item_people');
  });

  it('has only columns a backup can hold: one other would make every backup "damaged"', () => {
    const unsupported = backupTables.flatMap((table) =>
      getTableConfig(table)
        .columns.filter((column) => !backupColumnTypes.includes(column.dataType))
        .map((column) => `${getTableName(table)}.${column.name}: ${column.dataType}`),
    );
    expect(unsupported).toEqual([]);
  });

  it('still lists every table the first backups had', () => {
    expect(backupTables.map((table) => getTableName(table))).toEqual(
      expect.arrayContaining([...tablesInEveryBackup]),
    );
  });
});

describe('backupTables and foreign keys', () => {
  const listed: string[] = backupTables.map((table) => getTableName(table));
  const references = backupTables.flatMap((table) =>
    getTableConfig(table).foreignKeys.map((key) => ({
      child: getTableName(table),
      parent: getTableName(key.reference().foreignTable),
    })),
  );

  it('finds the foreign keys of the listed tables', () => {
    expect(references.length).toBeGreaterThanOrEqual(22);
  });

  it('lists every table a listed table points at, before it', () => {
    const position = (name: string) => listed.indexOf(name);
    const problems = references
      .filter(({ child, parent }) => parent !== child)
      .filter(({ child, parent }) => position(parent) < 0 || position(parent) > position(child))
      .map(({ child, parent }) => `${child} -> ${parent}`);
    expect(problems).toEqual([]);
  });

  it("carries the Home layout but not this phone's settings or the event outbox", () => {
    expect(listed).toEqual(expect.arrayContaining(['home_groups', 'home_apps']));
    for (const name of ['settings', 'home_app_usage', 'core_events', 'core_event_cursor'])
      expect(listed).not.toContain(name);
  });
});
