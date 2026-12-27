import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync } from 'expo-sqlite';

import { cacheStatements, type StatementCache } from './statement-cache';

// Opened lazily on first use, never at import time: modules reachable from _layout.tsx are
// evaluated in every bundle and test, and a native call at import breaks them (review-lessons L-001).
let instance: ReturnType<typeof drizzle> | undefined;
let statements: StatementCache | undefined;

/** The database's file name, for what copies or measures the file itself. */
export const databaseName = 'hive.db';

/**
 * Connection settings applied once when the database opens: write-ahead logging (readers never
 * wait for a writer), NORMAL sync (safe with WAL, far fewer fsyncs) and a wait instead of an
 * immediate "database is locked". Foreign keys are switched on later by `enableForeignKeys`.
 */
export const connectionPragmas =
  'PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 5000;';

/** The app's single local database. All reads and writes go through Drizzle (docs/agent-rules/07). */
export function getDb() {
  if (!instance) {
    const client = openDatabaseSync(databaseName);
    client.execSync(connectionPragmas);
    statements = cacheStatements(client);
    instance = drizzle(client);
  }
  return instance;
}

/** Closes the connection; the next `getDb()` opens the database again. */
export function closeDb(): void {
  releaseStatements();
  instance?.$client.closeSync();
  instance = undefined;
  statements = undefined;
}

/**
 * Finalizes every kept prepared statement; the next query prepares its own again. Needed before the
 * whole database is replaced under the connection: a statement still holding a cursor blocks that.
 */
export function releaseStatements(): void {
  statements?.clear();
}

/**
 * Lets SQLite refresh the statistics its query planner uses. Cheap and usually a no-op, meant for
 * when the app goes to the background (https://sqlite.org/lang_analyze.html).
 */
export function optimizeDb(): void {
  getDb().$client.execSync('PRAGMA analysis_limit = 400; PRAGMA optimize;');
}

/**
 * How many rows were written since the database was opened: the same number twice means that nothing
 * changed in between. Null when it can't be told.
 */
export function writeCount(): number | null {
  try {
    return getDb().get<{ count: number }>(sql`SELECT total_changes() AS count`).count;
  } catch {
    return null;
  }
}

/**
 * Turns on foreign keys (and with them every `ON DELETE CASCADE`). Called only after the
 * migrations: they run inside one transaction, where `PRAGMA foreign_keys = OFF` is ignored, so a
 * migration that rebuilds a parent table would otherwise cascade-delete its children.
 */
export function enableForeignKeys(): void {
  getDb().$client.execSync('PRAGMA foreign_keys = ON;');
}

/**
 * Runs `work` with foreign keys off, then switches them back on. For copying whole tables (backup
 * restore), where rows arrive as they were saved. The pragma is ignored inside a transaction, so
 * this wraps it from the outside.
 */
export function withoutForeignKeys<T>(work: () => T): T {
  const client = getDb().$client;
  client.execSync('PRAGMA foreign_keys = OFF;');
  try {
    return work();
  } finally {
    client.execSync('PRAGMA foreign_keys = ON;');
  }
}
