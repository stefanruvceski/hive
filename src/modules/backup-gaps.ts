// Which apps a restore would leave empty. Lives here because only the registry level knows every app.
import { getTableName } from 'drizzle-orm';

import type { AppBackup } from '@/lib/backup/app-backup';
import { getDb } from '@/lib/db/client';

import { backupTables } from './backup-tables';
import { hiveModules } from './registry';

/**
 * Titles of the apps that have data now and none in `backup`: a file from before an app existed is
 * a good backup, but restoring it deletes everything in that app.
 */
export function appsLeftEmpty(backup: AppBackup): string[] {
  const db = getDb();
  return hiveModules
    .filter(({ id }) => {
      const tables = backupTables.filter((table) =>
        getTableName(table).startsWith(`${id.replaceAll('-', '_')}_`),
      );
      return (
        tables.every((table) => (backup.tables[getTableName(table)] ?? []).length === 0) &&
        tables.some((table) => db.select().from(table).limit(1).all().length > 0)
      );
    })
    .map(({ title }) => title);
}
