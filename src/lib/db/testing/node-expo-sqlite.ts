// Jest only, never bundled: `openDatabaseSync` from expo-sqlite, backed by Node's built-in SQLite
// (`node:sqlite`, Node >= 22.13) and an in-memory database. It implements the slice of the sync API
// that drizzle-orm/expo-sqlite and src/lib/db/client.ts use, so tests run the real queries,
// migrations and foreign keys. Use it through `openTestDatabase()` (./index.ts).

import { DatabaseSync, type StatementSync } from 'node:sqlite';

type Params = Parameters<StatementSync['run']>;

// expo-sqlite takes `undefined` and booleans; node:sqlite takes neither.
function toNode(params: unknown[] | undefined): Params {
  return (params ?? []).map((value) => {
    if (value === undefined) return null;
    if (typeof value === 'boolean') return value ? 1 : 0;
    return value as Params[number];
  });
}

function statement(db: DatabaseSync, sql: string) {
  const rows = db.prepare(sql);
  // A statement without a result (INSERT, CREATE…) cannot be put in array mode.
  let arrays: StatementSync | undefined;
  const asArrays = () => {
    if (!arrays) {
      arrays = db.prepare(sql);
      arrays.setReturnArrays(true);
    }
    return arrays;
  };
  const returnsRows = (params: Params) => {
    try {
      return { rows: rows.all(...params) };
    } catch (error) {
      if (String(error).includes('does not return data')) return null;
      throw error;
    }
  };
  return {
    executeSync(params?: unknown[]) {
      const args = toNode(params);
      // Reads and writes both arrive here; run() for statements that return nothing.
      const read = /^\s*(select|pragma|with)\b/i.test(sql) || /\breturning\b/i.test(sql);
      if (read) {
        const result = returnsRows(args);
        const all = result?.rows ?? [];
        return {
          changes: 0,
          lastInsertRowId: 0,
          getAllSync: () => all,
          getFirstSync: () => all[0] ?? null,
        };
      }
      const { changes, lastInsertRowid } = rows.run(...args);
      return {
        changes: Number(changes),
        lastInsertRowId: Number(lastInsertRowid),
        getAllSync: () => [],
        getFirstSync: () => null,
      };
    },
    executeForRawResultSync(params?: unknown[]) {
      const all = asArrays().all(...toNode(params));
      return { getAllSync: () => all, getFirstSync: () => all[0] ?? null };
    },
    finalizeSync() {},
  };
}

type OpenOptions = { useNewConnection?: boolean };

/**
 * The databases a test has "on disk", by path. The app's own is replaced by an empty one each time
 * it is opened; one opened with `useNewConnection` (a copy, or a second reader) is found again.
 */
export const testDatabases = new Map<string, DatabaseSync>();

export const defaultDatabaseDirectory = '/data/SQLite';

export function openDatabaseSync(
  name: string,
  options: OpenOptions = {},
  directory = defaultDatabaseDirectory,
) {
  const path = `${directory}/${name}`;
  const shared = options.useNewConnection ? testDatabases.get(path) : undefined;
  const db = shared ?? new DatabaseSync(':memory:');
  if (!shared) {
    // Foreign keys start off, as in SQLite on the phone (node:sqlite would switch them on); the app
    // turns them on itself after the migrations (enableForeignKeys).
    db.exec('PRAGMA foreign_keys = OFF;');
    testDatabases.set(path, db);
  }
  const client = {
    /** Read by the backup functions below. */
    node: db,
    execSync: (sql: string) => db.exec(sql),
    prepareSync: (sql: string) => statement(db, sql),
    getFirstSync: (sql: string) => db.prepare(sql).get() ?? null,
    getFirstAsync: async (sql: string) => db.prepare(sql).get() ?? null,
    closeSync: () => {
      // A second connection leaves the database to the others.
      if (options.useNewConnection) return;
      testDatabases.delete(path);
      db.close();
    },
  };
  return client;
}

type TestDatabase = { node: DatabaseSync };
type Copy = { sourceDatabase: TestDatabase; destDatabase: TestDatabase };

/** Makes `destDatabase` a copy of `sourceDatabase`, as SQLite's backup API does. */
export function backupDatabaseSync({ sourceDatabase, destDatabase }: Copy) {
  const from = sourceDatabase.node;
  const to = destDatabase.node;
  const objects = (db: DatabaseSync) =>
    db
      .prepare(
        "SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY type = 'table' DESC",
      )
      .all() as { type: string; name: string; sql: string }[];
  const foreignKeys = to.prepare('PRAGMA foreign_keys').get() as { foreign_keys: number };
  to.exec('PRAGMA foreign_keys = OFF;');
  for (const { type, name } of objects(to)) {
    if (type === 'table') to.exec(`DROP TABLE "${name}"`);
  }
  const copyRows = (table: string) => {
    const rows = from.prepare(`SELECT * FROM "${table}"`).all() as Record<string, Params[number]>[];
    for (const row of rows) {
      const values = Object.values(row);
      const holes = values.map(() => '?').join(', ');
      to.prepare(`INSERT INTO "${table}" VALUES (${holes})`).run(...values);
    }
  };
  for (const { type, name, sql } of objects(from)) {
    to.exec(sql);
    if (type === 'table') copyRows(name);
  }
  // Where AUTOINCREMENT ids go on.
  to.exec('DELETE FROM sqlite_sequence');
  copyRows('sqlite_sequence');
  to.exec(`PRAGMA foreign_keys = ${foreignKeys.foreign_keys};`);
}

export async function backupDatabaseAsync(copy: Copy) {
  backupDatabaseSync(copy);
}
