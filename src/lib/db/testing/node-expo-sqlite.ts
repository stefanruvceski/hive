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

export function openDatabaseSync(_name: string) {
  // Foreign keys start off, as in SQLite on the phone (node:sqlite would switch them on); the app
  // turns them on itself after the migrations (enableForeignKeys).
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = OFF;');
  return {
    execSync: (sql: string) => db.exec(sql),
    prepareSync: (sql: string) => statement(db, sql),
    closeSync: () => db.close(),
  };
}
