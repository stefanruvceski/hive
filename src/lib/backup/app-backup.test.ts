import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { homeApps, homeGroups } from '@/lib/db/schema';
import { sha256 } from '@/utils/sha256';

import {
  appBackupFileName,
  appBackupNamesNewestFirst,
  appBackupText,
  backupRowCount,
  buildAppBackup,
  type Digest,
  isBackupOld,
  isSameDayBackup,
  isWholeBackupText,
  openAppBackup,
  parseAppBackup,
} from './app-backup';

/** Stands in for the phone's native digest. */
const phoneDigest: Digest = async (value) => sha256(value);

const app = {
  moduleId: 'habits',
  groupId: 'body-mind',
  position: 0,
  pinnedPosition: null,
  hidden: false,
};
const group = { id: 'g1', name: 'Mine', position: 0 };
const tables = [homeGroups, homeApps] as const;
const file = (rows: Record<string, unknown[]>, extra: object = {}) =>
  JSON.stringify({ app: 'hive-backup', version: 1, exportedAt: 'x', tables: rows, ...extra });

describe('parseAppBackup', () => {
  it('reads what appBackupText wrote', async () => {
    const built = await appBackupText(
      buildAppBackup(
        {
          home_apps: [app],
          home_groups: [group],
        },
        new Date('2026-11-05T10:00:00Z'),
      ),
      phoneDigest,
    );
    const result = parseAppBackup(built, tables);
    expect(result).toMatchObject({ ok: true });
    expect(result.ok && result.backup.tables.home_apps).toEqual([app]);
  });

  it('refuses a backup whose rows no longer match its checksum', async () => {
    const built = JSON.parse(
      await appBackupText(
        buildAppBackup({ home_apps: [app] }, new Date('2026-11-05T10:00:00Z')),
        phoneDigest,
      ),
    );
    expect(built.checksum).toMatch(/^[0-9a-f]{64}$/);
    const edited = { ...built, tables: { home_apps: [{ ...app, position: 5 }] } };
    expect(parseAppBackup(JSON.stringify(edited), tables)).toEqual({
      ok: false,
      reason: 'This backup is damaged and was not imported.',
    });
  });

  it('still reads an older backup that has no checksum', () => {
    expect(parseAppBackup(file({ home_apps: [app] }), tables)).toMatchObject({ ok: true });
  });

  it('treats a table the file lacks as empty', () => {
    const result = parseAppBackup(file({ home_apps: [app] }), tables);
    expect(result.ok && result.backup.tables.home_groups).toEqual([]);
  });

  it('refuses text that is not a Hive backup', () => {
    for (const text of ['nope', '[]', JSON.stringify({ app: 'hive-habits', version: 1 })]) {
      expect(parseAppBackup(text, tables)).toEqual({
        ok: false,
        reason: 'This file is not a Hive backup.',
      });
    }
  });

  it('refuses a backup from a newer app', () => {
    expect(parseAppBackup(file({}, { version: 99 }), tables)).toMatchObject({
      ok: false,
      reason: expect.stringContaining('newer version'),
    });
  });

  it('refuses a row with a wrong kind, a bad enum value, a missing column or a stray one', () => {
    const bad = [
      { ...app, position: '0' },
      { ...app, hidden: 'no' },
      { ...app, groupId: undefined },
      { ...app, extra: 1 },
    ];
    for (const row of bad) {
      expect(parseAppBackup(file({ home_apps: [row] }), tables)).toMatchObject({
        ok: false,
        reason: 'This backup is damaged and was not imported.',
      });
    }
  });

  it('lets a column with a default be left out', () => {
    const { hidden: _h, pinnedPosition: _p, ...rest } = app;
    expect(parseAppBackup(file({ home_apps: [rest] }), tables)).toMatchObject({ ok: true });
  });
});

describe('files this app must not import', () => {
  const now = new Date('2026-11-05T10:00:00Z');

  it('says to update the app for a file from a later database schema', async () => {
    const text = await appBackupText(
      buildAppBackup({ home_apps: [app] }, now, { schema: 9 }),
      phoneDigest,
    );
    expect(parseAppBackup(text, tables, { schema: 8 })).toMatchObject({
      ok: false,
      reason: expect.stringContaining('newer version'),
    });
    expect(parseAppBackup(text, tables, { schema: 9 })).toMatchObject({ ok: true });
  });

  it('never drops a table it does not know without a word', () => {
    expect(parseAppBackup(file({ home_apps: [app], health_steps: [{}] }), tables)).toMatchObject({
      ok: false,
      reason: expect.stringContaining('newer version'),
    });
  });

  it('refuses a file without tables, or without one every backup has', () => {
    const incomplete = { ok: false, reason: 'This backup is incomplete and was not imported.' };
    expect(parseAppBackup(file({}), tables)).toEqual(incomplete);
    expect(
      parseAppBackup(file({ home_apps: [app] }), tables, { required: ['home_groups'] }),
    ).toEqual(incomplete);
  });
});

describe('the checksum', () => {
  const now = new Date('2026-11-05T10:00:00Z');
  const outbox = {
    registered: ['money'],
    pending: [{ type: 'receipt.deleted', version: 1, payload: { version: 1 }, createdAt: 5 }],
  };
  const backup = buildAppBackup({ home_apps: [app] }, now, { schema: 1, outbox });

  it('covers the whole file and is checked by the native digest', async () => {
    const text = await appBackupText(backup, phoneDigest);
    const digest = jest.fn(phoneDigest);
    const result = await openAppBackup(text, tables, digest);

    expect(result).toMatchObject({ ok: true, backup: { outbox, schema: 1 } });
    expect(digest).toHaveBeenCalledTimes(1);
    expect(await openAppBackup(text.replace('2026-11-05', '2020-01-01'), tables, digest)).toEqual({
      ok: false,
      reason: 'This backup is damaged and was not imported.',
    });
  });

  it('is worked out in JavaScript when the native digest fails', async () => {
    const broken: Digest = () => Promise.reject(new Error('no native module'));
    const text = await appBackupText(backup, broken);
    // `sha256sum` of the file without its checksum.
    expect(text).toContain(
      ',"checksum":"e58ae0bf5c784f867e8ac14e9e670a13862d488249bfe5845d540fd3d345fcab"}',
    );
    expect(await openAppBackup(text, tables, broken)).toMatchObject({ ok: true });
  });

  it('still fits a file that was re-formatted on the way', async () => {
    const text = JSON.stringify(JSON.parse(await appBackupText(backup, phoneDigest)), null, 2);
    expect(parseAppBackup(text, tables)).toMatchObject({ ok: true });
  });

  it('of an older file covers its tables', () => {
    // `sha256sum` of the tables' JSON.
    const checksum = '995c6300a423706c5fd954c8eb2145aca992e73ffab7bc8e797b10330bd283ac';
    expect(parseAppBackup(file({ home_apps: [app] }, { checksum }), tables)).toMatchObject({
      ok: true,
    });
  });

  it('shows whether a file was written to its end', async () => {
    const text = await appBackupText(backup, phoneDigest);
    expect(isWholeBackupText(text)).toBe(true);
    expect(isWholeBackupText(text.slice(0, -10))).toBe(false);
  });
});

describe('column types', () => {
  const visits = sqliteTable('visits', {
    id: text('id').primaryKey(),
    at: integer('at', { mode: 'timestamp_ms' }).notNull(),
    tags: text('tags', { mode: 'json' }),
  });

  it('brings dates and JSON back as the app stores them', async () => {
    const row = { id: 'a', at: new Date(5), tags: ['x'] };
    const text = await appBackupText(buildAppBackup({ visits: [row] }, new Date()), phoneDigest);
    const result = parseAppBackup(text, [visits]);

    expect(result.ok && result.backup.tables.visits).toEqual([row]);
    expect(parseAppBackup(file({ visits: [{ id: 'a', at: 'soon' }] }), [visits]).ok).toBe(false);
  });
});

describe('backup file names', () => {
  it('names a backup by its day and time', () => {
    expect(appBackupFileName(new Date(2026, 10, 5, 9, 7))).toBe(
      'hive-backup-2026-11-05-090700.json',
    );
  });

  it('finds the newest of ours in a folder', () => {
    expect(
      appBackupNamesNewestFirst([
        'notes.txt',
        'hive-backup-2026-11-03.json',
        'hive-backup-2026-11-05.json',
        'hive-habits-2026-12-01.json',
      ])[0],
    ).toBe('hive-backup-2026-11-05.json');
    expect(appBackupNamesNewestFirst(['notes.txt'])).toEqual([]);
  });

  it('puts a backup with a time after the older kind of the same day', () => {
    expect(
      appBackupNamesNewestFirst([
        'hive-backup-2026-11-05.json',
        'hive-backup-2026-11-05-090700.json',
        'hive-backup-2026-11-05-210000.json',
      ]),
    ).toEqual([
      'hive-backup-2026-11-05-210000.json',
      'hive-backup-2026-11-05-090700.json',
      'hive-backup-2026-11-05.json',
    ]);
  });

  it('knows the backups and leftovers of one day', () => {
    const now = new Date(2026, 10, 5, 9);
    expect(isSameDayBackup('hive-backup-2026-11-05-070000.json', now)).toBe(true);
    expect(isSameDayBackup('hive-backup-2026-11-05.json.tmp.json', now)).toBe(true);
    expect(isSameDayBackup('hive-backup-2026-11-04.json', now)).toBe(false);
    expect(isSameDayBackup('my-2026-11-05.json', now)).toBe(false);
  });
});

describe('what a backup is worth', () => {
  it('counts its rows', () => {
    expect(backupRowCount(buildAppBackup({ a: [{}, {}], b: [{}] }, new Date()))).toBe(3);
  });

  it('calls a backup old after a month, or when there never was one', () => {
    const now = new Date('2026-12-22T10:00:00Z');
    expect(isBackupOld('2026-12-01T10:00:00Z', now)).toBe(false);
    expect(isBackupOld('2026-11-01T10:00:00Z', now)).toBe(true);
    expect(isBackupOld(null, now)).toBe(true);
    expect(isBackupOld('soon', now)).toBe(true);
  });
});
