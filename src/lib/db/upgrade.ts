import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';

import { logAppError } from '@/lib/error-log';

import { enableForeignKeys, getDb, withoutForeignKeys } from './client';
import migrations from './migrations/migrations';
import { loadSnapshot, pruneSnapshots, takeSnapshot } from './snapshots';

/** `new`: never migrated. `old`: it has data, and an app update changes its tables. */
function tablesAre(): 'new' | 'old' | 'current' {
  const db = getDb();
  const [table] = db.all<{ name: string }>(
    sql`SELECT name FROM sqlite_master WHERE type = 'table' AND name = '__drizzle_migrations'`,
  );
  if (!table) return 'new';
  const [last] = db.all<{ at: number | null }>(
    sql`SELECT max(created_at) AS at FROM __drizzle_migrations`,
  );
  const newest = migrations.journal.entries.at(-1)?.when ?? 0;
  if (typeof last?.at !== 'number') return 'new';
  return last.at < newest ? 'old' : 'current';
}

/**
 * For work without a screen (`src/modules/background.ts`): whether the tables are the ones this
 * version of Hive knows. Nothing is updated here: an update belongs to a start the user sees.
 */
export function readyWithoutScreens(): boolean {
  if (tablesAre() !== 'current') return false;
  enableForeignKeys();
  return true;
}

/**
 * Applies every pending migration, then switches foreign keys on (docs/agent-rules/07 §8): the order
 * matters, see `enableForeignKeys`. An update that changes the tables copies the database first. If
 * that copy can't be made (a full phone) the update still runs: it is one transaction, so a failed
 * one leaves the data as it was.
 */
export async function upgradeDb(): Promise<void> {
  let copied = false;
  try {
    if (tablesAre() === 'old') {
      takeSnapshot('before-update');
      copied = true;
    }
  } catch (error) {
    logAppError('snapshot', error);
  }
  await migrate(getDb(), migrations);
  enableForeignKeys();
  // Only now: until the update succeeded, an older copy may be the one that matters.
  if (copied) pruneSnapshots();
}

/**
 * Puts a copy back in place of everything in the app. What is there now is copied first, so this
 * can be undone the same way. A copy from before an update is brought up to date after loading.
 */
export async function restoreSnapshot(name: string): Promise<void> {
  const safety = takeSnapshot('before-restore');
  try {
    withoutForeignKeys(() => loadSnapshot(name));
    getDb().$client.execSync('PRAGMA foreign_keys = OFF;');
    await migrate(getDb(), migrations);
    enableForeignKeys();
  } catch (error) {
    withoutForeignKeys(() => loadSnapshot(safety));
    throw error;
  }
  pruneSnapshots();
}
