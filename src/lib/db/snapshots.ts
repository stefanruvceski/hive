// Copies of the whole database on the phone itself: one a day, one before an app update changes the
// tables and one before a restore replaces the data. They undo mistakes; they do not replace a
// backup, because they go when the app is deleted.
import { Directory, File } from 'expo-file-system';
import {
  backupDatabaseAsync,
  backupDatabaseSync,
  defaultDatabaseDirectory,
  openDatabaseSync,
  type SQLiteDatabase,
} from 'expo-sqlite';

import { toIsoDate } from '@/utils/format-date';

import { databaseName, getDb, releaseStatements } from './client';

export type SnapshotKind = 'daily' | 'before-update' | 'before-restore';

export type Snapshot = {
  /** The file's name, its key. */
  name: string;
  kind: SnapshotKind;
  /** Epoch milliseconds it was made. */
  madeAt: number;
  bytes: number;
};

/** How many of each kind stay on the phone; each one is the size of the database. */
const KEEP: Record<SnapshotKind, number> = { daily: 3, 'before-update': 1, 'before-restore': 1 };

const fileName = /^(daily|before-update|before-restore)-(\d+)\.db$/;
const partial = '.partial';
const partialName = /-(\d+)\.db\.partial$/;
/** Longer than any copy takes: after this an unfinished one was abandoned. */
const ABANDONED_MS = 60 * 60 * 1000;

const databaseDirectory = () => String(defaultDatabaseDirectory);
const snapshotPath = () => `${databaseDirectory()}/snapshots`;
const snapshotFolder = () => new Directory(`file://${snapshotPath()}`);
/** A connection of its own, never the cached one the app reads and writes through. */
const ownConnection = { useNewConnection: true };

const snapshotFiles = (): File[] => {
  const folder = snapshotFolder();
  if (!folder.exists) return [];
  return folder.list().filter((entry): entry is File => entry instanceof File);
};

/** The copies on the phone, the newest first. */
export function listSnapshots(): Snapshot[] {
  return snapshotFiles()
    .flatMap((file) => {
      const [, kind, madeAt] = fileName.exec(file.name) ?? [];
      return kind && madeAt
        ? [
            {
              name: file.name,
              kind: kind as SnapshotKind,
              madeAt: Number(madeAt),
              bytes: file.size,
            },
          ]
        : [];
    })
    .sort((a, b) => b.madeAt - a.madeAt);
}

/** Opens the unfinished copy to write into; `finish` gives it its real name. */
function startCopy(kind: SnapshotKind, now: Date) {
  snapshotFolder().create({ intermediates: true, idempotent: true });
  const name = `${kind}-${now.getTime()}.db`;
  return {
    copy: openDatabaseSync(`${name}${partial}`, ownConnection, snapshotPath()),
    // Only a finished copy has a name `listSnapshots` knows: one the app died in is never offered.
    finish: () => new File(snapshotFolder(), `${name}${partial}`).rename(name),
    name,
  };
}

/** Closes a copy as one plain file: no write-ahead log next to it. */
function closeCopy(copy: SQLiteDatabase) {
  copy.execSync('PRAGMA journal_mode = DELETE;');
  copy.closeSync();
}

/** Copies the database as it is now; the caller waits for it. */
export function takeSnapshot(kind: SnapshotKind, now = new Date()): string {
  const { copy, finish, name } = startCopy(kind, now);
  try {
    backupDatabaseSync({ sourceDatabase: getDb().$client, destDatabase: copy });
  } finally {
    closeCopy(copy);
  }
  finish();
  return name;
}

/**
 * Makes today's copy unless there is one. Runs beside the app: it reads through a second
 * connection, so it sees one consistent state and never waits for (or holds up) a write. A copy
 * that SQLite finds damaged is thrown away, so good older copies are never pushed out by it.
 */
export async function takeDailySnapshot(now = new Date()): Promise<void> {
  const today = toIsoDate(now);
  const madeToday = listSnapshots().some(
    (s) => s.kind === 'daily' && toIsoDate(new Date(s.madeAt)) === today,
  );
  if (madeToday) return;
  const { copy, finish } = startCopy('daily', now);
  try {
    const source = openDatabaseSync(databaseName, ownConnection);
    try {
      await backupDatabaseAsync({ sourceDatabase: source, destDatabase: copy });
    } finally {
      source.closeSync();
    }
    const check = await copy.getFirstAsync<{ quick_check: string }>('PRAGMA quick_check(1);');
    if (check?.quick_check !== 'ok') throw new Error('The database failed its integrity check.');
  } finally {
    closeCopy(copy);
  }
  finish();
  pruneSnapshots();
}

/** Deletes abandoned copies and all but the newest few of each kind. */
export function pruneSnapshots(): void {
  const seen: Partial<Record<SnapshotKind, number>> = {};
  const kept = new Set<string>();
  for (const { kind, name } of listSnapshots()) {
    const count = (seen[kind] ?? 0) + 1;
    seen[kind] = count;
    if (count <= KEEP[kind]) kept.add(name);
  }
  for (const file of snapshotFiles()) {
    const startedAt = Number(partialName.exec(file.name)?.[1] ?? 0);
    const beingMade = Date.now() - startedAt < ABANDONED_MS;
    if (!kept.has(file.name) && !beingMade) file.delete();
  }
}

/** Deletes every copy: for "delete all data". */
export function deleteSnapshots(): void {
  for (const file of snapshotFiles()) file.delete();
}

/** Replaces the live database's content with a copy's. Foreign keys must be off. */
export function loadSnapshot(name: string): void {
  if (!listSnapshots().some((snapshot) => snapshot.name === name)) {
    throw new Error('This copy is no longer on the phone.');
  }
  const source = openDatabaseSync(name, ownConnection, snapshotPath());
  try {
    releaseStatements();
    backupDatabaseSync({ sourceDatabase: source, destDatabase: getDb().$client });
  } finally {
    source.closeSync();
  }
}

/** The database file and its write-ahead log. */
export function databaseFiles(): File[] {
  return [databaseName, `${databaseName}-wal`]
    .map((name) => new File(`file://${databaseDirectory()}/${name}`))
    .filter((file) => file.exists);
}
