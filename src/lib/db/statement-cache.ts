import type { SQLiteDatabase, SQLiteStatement } from 'expo-sqlite';

/** More than any screen uses at once; the app's distinct queries number in the low hundreds. */
const MAX_STATEMENTS = 64;

export type StatementCache = { clear: () => void };

/**
 * Makes `client.prepareSync` reuse prepared statements. Drizzle prepares one for every query and
 * never finalizes it, and expo-sqlite keeps each until the database closes, so memory would grow
 * with every read and write. The most recently used are kept by their SQL text; the one unused
 * longest is finalized when a new one needs its place.
 *
 * Safe because every query runs synchronously to its end before the next is prepared. Don't hold on
 * to a statement (Drizzle's `.prepare()`): it may be finalized by the time it runs.
 */
export function cacheStatements(
  client: Pick<SQLiteDatabase, 'prepareSync'>,
  max = MAX_STATEMENTS,
): StatementCache {
  const prepare = client.prepareSync.bind(client);
  // A Map keeps insertion order: the first entry is the one unused longest.
  const kept = new Map<string, { statement: SQLiteStatement; finalize: () => void }>();

  const drop = (source: string) => {
    const entry = kept.get(source);
    if (!entry) return;
    kept.delete(source);
    try {
      entry.finalize();
    } catch {
      // SQLite repeats the error of the statement's last run here; it is finalized all the same.
    }
  };

  client.prepareSync = (source) => {
    const hit = kept.get(source);
    if (hit) {
      kept.delete(source);
      kept.set(source, hit);
      return hit.statement;
    }
    const statement = prepare(source);
    const finalize = statement.finalizeSync.bind(statement);
    // expo-sqlite's own helpers (getAllSync, runSync) finalize what they prepared: forget it then.
    statement.finalizeSync = () => {
      kept.delete(source);
      finalize();
    };
    kept.set(source, { statement, finalize });
    if (kept.size > max) {
      const [oldest] = kept.keys();
      if (oldest !== undefined) drop(oldest);
    }
    return statement;
  };

  return {
    clear: () => {
      for (const source of [...kept.keys()]) drop(source);
    },
  };
}
