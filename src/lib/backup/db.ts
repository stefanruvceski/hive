// Reads every listed table into a backup and replaces them all from one, all or nothing.
// Which tables, and in which order (parents before children), is the shell's list: the caller's.
import { getTableColumns, getTableName, type Table } from 'drizzle-orm';
import type { SQLiteTable } from 'drizzle-orm/sqlite-core';

import { getDb, withoutForeignKeys } from '@/lib/db/client';
import { coreEvents } from '@/lib/db/schema';

import { type AppBackup, buildAppBackup } from './app-backup';

type Row = Record<string, unknown>;

/** Every listed table as one backup, made now. */
export function readAppBackup(tables: readonly Table[], now = new Date()): AppBackup {
  const db = getDb();
  const rows: Record<string, Row[]> = {};
  for (const table of tables)
    rows[getTableName(table)] = db
      .select()
      .from(table as SQLiteTable)
      .all();
  return buildAppBackup(rows, now);
}

/**
 * SQLite caps the bound variables of one statement (999 on older builds), so rows go in batches
 * sized by the table's column count: a wide table gets fewer rows per INSERT.
 */
export const batchSize = (table: Table): number =>
  Math.max(1, Math.floor(900 / Object.keys(getTableColumns(table)).length));

/**
 * Replaces the listed tables' rows with the backup's, all or nothing; children are cleared first,
 * parents filled first. Foreign keys are off for the copy, so the rows come back exactly as they
 * were saved (a backup made before foreign keys were on may hold a stray child row).
 *
 * Events not yet consumed are dropped in the same transaction: they describe the data being
 * replaced, and a consumer reading them after the restore would rebuild rows the backup does not
 * have (a receipt saved after the backup would come back as a phantom money entry).
 */
export function replaceFromBackup(tables: readonly Table[], backup: AppBackup): void {
  withoutForeignKeys(() =>
    getDb().transaction((tx) => {
      tx.delete(coreEvents).run();
      for (const table of [...tables].reverse()) tx.delete(table as SQLiteTable).run();
      for (const table of tables) {
        const rows = backup.tables[getTableName(table)] ?? [];
        const batch = batchSize(table);
        for (let at = 0; at < rows.length; at += batch) {
          tx.insert(table as SQLiteTable)
            .values(rows.slice(at, at + batch))
            .run();
        }
      }
    }),
  );
}
