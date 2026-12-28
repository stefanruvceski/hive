import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';

import { deleteKeptFiles } from '../kept-files';
import { forgetSecrets } from '../secrets';
import { enableForeignKeys, getDb, releaseStatements, withoutForeignKeys } from './client';
import migrations from './migrations/migrations';
import { deleteSharedFiles } from './share-database';
import { deleteSnapshots } from './snapshots';

const quoted = (name: string) => sql.identifier(name);

/**
 * Deletes everything Hive keeps in its database, settings, saved keys, the copies on the phone and the
 * files apps keep included, and leaves it as on the first start. Backups in the user's own folder are not touched.
 * The caller has asked the user twice and refreshes every query afterwards.
 *
 * The copies go last: until the tables are gone for good, they are still a way back.
 */
export async function deleteAllData(): Promise<void> {
  // First, so no key is left behind if something below fails.
  await forgetSecrets();
  const db = getDb();
  releaseStatements();
  withoutForeignKeys(() =>
    db.transaction((tx) => {
      const tables = tx.all<{ name: string }>(
        sql`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\'`,
      );
      for (const { name } of tables) tx.run(sql`DROP TABLE ${quoted(name)}`);
    }),
  );
  releaseStatements();
  db.$client.execSync('PRAGMA foreign_keys = OFF;');
  await migrate(db, migrations);
  enableForeignKeys();
  // Rewrites the file, so deleted rows do not stay readable in its free pages or its log.
  db.$client.execSync('VACUUM; PRAGMA wal_checkpoint(TRUNCATE);');
  deleteSnapshots();
  deleteSharedFiles();
  deleteKeptFiles();
}
