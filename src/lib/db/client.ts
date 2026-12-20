import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync } from 'expo-sqlite';

// Opened lazily on first use, never at import time: modules reachable from _layout.tsx are
// evaluated in every bundle and test, and a native call at import breaks them (review-lessons L-001).
let instance: ReturnType<typeof drizzle> | undefined;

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
    const client = openDatabaseSync('hive.db');
    client.execSync(connectionPragmas);
    instance = drizzle(client);
  }
  return instance;
}

/** Closes the connection; the next `getDb()` opens the database again. */
export function closeDb(): void {
  instance?.$client.closeSync();
  instance = undefined;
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
