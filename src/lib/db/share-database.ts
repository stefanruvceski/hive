import { Directory, File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';
import { backupDatabaseSync, openDatabaseSync } from 'expo-sqlite';

import { logAppError } from '@/lib/error-log';

import { getDb } from './client';
import { databaseFiles } from './snapshots';

const pathOf = (folder: { uri: string }) =>
  folder.uri.replace(/^file:\/\//, '').replace(/\/+$/, '');

/** Deletes what was handed to the share sheet before: each file holds all the data. */
export function deleteSharedFiles(): void {
  for (const file of new Directory(Paths.cache).list()) {
    if (file instanceof File && file.name.startsWith('hive-')) file.delete();
  }
}

/** One plain file with everything, also what is still in the write-ahead log. */
function copyDatabase(name: string): File {
  const copy = openDatabaseSync(name, { useNewConnection: true }, pathOf(Paths.cache));
  try {
    backupDatabaseSync({ sourceDatabase: getDb().$client, destDatabase: copy });
    copy.execSync('PRAGMA journal_mode = DELETE;');
  } finally {
    copy.closeSync();
  }
  return new File(Paths.cache, name);
}

/**
 * Opens the share sheet with the database file: the way out for the user's data when Hive can't
 * open or update it. A database SQLite can't read is shared byte for byte.
 */
export async function shareDatabaseFile(now = Date.now()): Promise<void> {
  const name = `hive-database-${now}.db`;
  let file: File;
  try {
    deleteSharedFiles();
    file = copyDatabase(name);
  } catch (error) {
    logAppError('share-database', error);
    const [original] = databaseFiles();
    if (!original) throw new Error('There is no database file on this phone.');
    file = new File(Paths.cache, name);
    if (file.exists) file.delete();
    original.copySync(file);
  }
  await shareAsync(file.uri, { mimeType: 'application/octet-stream', UTI: 'public.database' });
}
