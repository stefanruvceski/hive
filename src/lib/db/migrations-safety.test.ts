// Migration 0020 rebuilds money_entries (DROP TABLE + rename). SQLite ignores
// `PRAGMA foreign_keys = OFF` inside the migrator's transaction, so if foreign keys were already on,
// the DROP would cascade-delete every money_items row. Foreign keys are switched on only after the
// migrations (enableForeignKeys); this pins that order against a database that already has receipts.
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';

import { closeDb, enableForeignKeys, getDb } from './client';
import migrations from './migrations/migrations';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));

type Column = { name: string; type: string; notnull: number; dflt_value: string | null };

const BEFORE_0020 = migrations.journal.entries.findIndex((entry) => entry.tag.startsWith('0020_'));

/** The migrations up to and including 0019, as an install from before 0020 had them. */
function migrationsBefore0020() {
  const entries = migrations.journal.entries.slice(0, BEFORE_0020);
  const files = Object.fromEntries(
    Object.entries(migrations.migrations).filter(([,], index) => index < BEFORE_0020),
  );
  return { journal: { ...migrations.journal, entries }, migrations: files };
}

/** Inserts one row, giving every required column without a default a placeholder of its type. */
function insertRow(table: string, values: Record<string, string | number>) {
  const db = getDb();
  const columns = db.all<Column>(sql.raw(`PRAGMA table_info(${table})`));
  const row: Record<string, string | number> = {};
  for (const column of columns)
    if (column.notnull && column.dflt_value === null)
      row[column.name] = column.type.toLowerCase() === 'integer' ? 0 : 'x';
  Object.assign(row, values);
  const names = Object.keys(row);
  db.run(
    sql`INSERT INTO ${sql.identifier(table)} (${sql.join(
      names.map((name) => sql.identifier(name)),
      sql`, `,
    )}) VALUES (${sql.join(
      names.map((name) => sql`${row[name]}`),
      sql`, `,
    )})`,
  );
}

async function seedBefore0020() {
  closeDb();
  const db = getDb();
  await migrate(db, migrationsBefore0020());
  insertRow('money_categories', { id: 'c1' });
  insertRow('money_entries', { id: 'e1', category_id: 'c1' });
  insertRow('money_items', { id: 'i1', entry_id: 'e1', category_id: 'c1', position: 0 });
  insertRow('money_items', { id: 'i2', entry_id: 'e1', category_id: 'c1', position: 1 });
  return db;
}

function itemCount() {
  return getDb().get<{ n: number }>(sql`SELECT count(*) AS n FROM money_items`).n;
}

describe('migration 0020 and foreign keys', () => {
  afterEach(() => closeDb());

  it('keeps every money_items row when foreign keys are switched on after the migrations', async () => {
    const db = await seedBefore0020();
    expect(itemCount()).toBe(2);

    await migrate(db, migrations);
    enableForeignKeys();

    expect(itemCount()).toBe(2);
    expect(db.all(sql`PRAGMA foreign_key_check`)).toEqual([]);
  });

  it('would lose them if foreign keys were on during the migrations (why the order matters)', async () => {
    const db = await seedBefore0020();
    enableForeignKeys();

    await migrate(db, migrations);

    expect(itemCount()).toBe(0);
  });
});

describe('the order of the migrations', () => {
  // A phone applies only what is newer than the last one it has. Two branches that each add one can
  // land the other way round: the older would then be skipped for good, and its tables be missing.
  it('is the order they were made in', () => {
    const made = migrations.journal.entries.map((entry) => entry.when);

    expect(made).toEqual([...new Set(made)].sort((a, b) => a - b));
  });
});
