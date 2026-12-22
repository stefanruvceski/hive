import { sql } from 'drizzle-orm';
import type { SQLiteDatabase, SQLiteStatement } from 'expo-sqlite';

import { cacheStatements } from './statement-cache';
import { openTestDatabase } from './testing';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));

/** A connection that counts what is prepared and not yet finalized. */
function fakeClient() {
  const open = new Set<string>();
  const prepareSync = jest.fn((source: string) => {
    open.add(source);
    const finalizeSync = () => {
      open.delete(source);
      if (source.startsWith('bad')) throw new Error('constraint failed');
    };
    return { finalizeSync } as SQLiteStatement;
  });
  const client: Pick<SQLiteDatabase, 'prepareSync'> = { prepareSync };
  return { client, prepareSync, open };
}

describe('cacheStatements', () => {
  it('prepares the same SQL once', () => {
    const { client, prepareSync } = fakeClient();
    cacheStatements(client);

    expect(client.prepareSync('a')).toBe(client.prepareSync('a'));
    expect(prepareSync).toHaveBeenCalledTimes(1);
  });

  it('finalizes the statement unused longest when it is full', () => {
    const { client, open } = fakeClient();
    cacheStatements(client, 2);
    client.prepareSync('a');
    client.prepareSync('b');
    client.prepareSync('a');
    client.prepareSync('c');

    expect([...open]).toEqual(['a', 'c']);
  });

  it('prepares again after a statement was finalized by its user', () => {
    const { client, prepareSync } = fakeClient();
    cacheStatements(client);
    client.prepareSync('a').finalizeSync();
    client.prepareSync('a');

    expect(prepareSync).toHaveBeenCalledTimes(2);
  });

  it('clears everything, also a statement whose last run failed', () => {
    const { client, open } = fakeClient();
    const cache = cacheStatements(client);
    client.prepareSync('bad insert');
    client.prepareSync('b');
    cache.clear();

    expect(open.size).toBe(0);
  });

  it('keeps Drizzle queries correct when a statement is reused with other values', async () => {
    const db = await openTestDatabase();
    const add = (id: string) =>
      db.run(sql`INSERT INTO home_groups (id, name, position) VALUES (${id}, 'x', 0)`);
    add('a');
    expect(() => add('a')).toThrow();
    add('b');

    expect(db.all<{ id: string }>(sql`SELECT id FROM home_groups ORDER BY id`)).toEqual([
      { id: 'a' },
      { id: 'b' },
    ]);
  });
});
