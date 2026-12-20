// The part of Node's built-in SQLite (`node:sqlite`) the Jest-only database uses
// (src/lib/db/testing/node-expo-sqlite.ts). The app has no Node types, and never loads this module.
declare module 'node:sqlite' {
  type SqliteValue = string | number | bigint | null | Uint8Array;

  export class StatementSync {
    run(...params: SqliteValue[]): { changes: number | bigint; lastInsertRowid: number | bigint };
    all(...params: SqliteValue[]): unknown[];
    get(...params: SqliteValue[]): unknown;
    setReturnArrays(enabled: boolean): void;
  }

  export class DatabaseSync {
    constructor(path: string);
    exec(sql: string): void;
    prepare(sql: string): StatementSync;
    close(): void;
  }
}
