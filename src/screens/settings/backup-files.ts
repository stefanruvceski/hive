// The only place in Settings that talks to expo-file-system and expo-sharing: where the all-apps
// backup is written, found again and read. lib/backup/app-backup.ts checks what a file holds.
import { Directory, File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

import { appBackupFileName, latestAppBackupName } from '@/lib/backup/app-backup';

const mimeType = 'application/json';

/** Lets the user choose the backup folder; null when they cancel. */
export async function pickBackupFolder(): Promise<{ uri: string; name: string } | null> {
  try {
    const folder = await Directory.pickDirectoryAsync();
    return { uri: folder.uri, name: folder.name };
  } catch {
    return null;
  }
}

/**
 * Writes today's backup into the folder, replacing one made earlier the same day. The text goes to
 * a `.tmp` file first; only once it is fully written is the old file removed and the new one given
 * its name, so a failed write never costs the backup that was already there.
 */
export async function writeBackupToFolder(
  folderUri: string,
  text: string,
  now: Date,
): Promise<void> {
  const folder = new Directory(folderUri);
  const name = appBackupFileName(now);
  const tmpName = `${name}.tmp`;
  const named = (n: string) =>
    folder.list().filter((entry): entry is File => entry instanceof File && entry.name === n);
  // A .tmp left by an earlier failed write is only a partial copy.
  for (const stale of named(tmpName)) stale.delete();
  const tmp = folder.createFile(tmpName, mimeType);
  try {
    await tmp.write(text);
  } catch (error) {
    tmp.delete();
    throw error;
  }
  for (const old of named(name)) old.delete();
  tmp.rename(name);
}

/** Larger than any real backup: a bigger file is refused before it is read into memory. */
export const MAX_BACKUP_BYTES = 64 * 1024 * 1024;

/** The file's text, unless it is too large to be a backup. */
async function backupText(file: File): Promise<string> {
  if (typeof file.size === 'number' && file.size > MAX_BACKUP_BYTES) {
    throw new Error('This file is too large to be a Hive backup.');
  }
  return file.text();
}

/** The text of the newest backup in the folder; null when it has none. */
export async function readLatestFromFolder(folderUri: string): Promise<string | null> {
  const files = new Directory(folderUri)
    .list()
    .filter((entry): entry is File => entry instanceof File);
  const name = latestAppBackupName(files.map((file) => file.name));
  const file = name === null ? undefined : files.find((f) => f.name === name);
  return file ? backupText(file) : null;
}

/** Lets the user pick a file and returns its text; null when they cancel. */
export async function pickBackupText(): Promise<string | null> {
  const picked = await File.pickFileAsync({ mimeTypes: [mimeType, 'text/plain'] });
  return picked.canceled ? null : backupText(picked.result);
}

/** Writes the backup to a temporary file and opens the share sheet (Files, AirDrop, Drive…). */
export async function shareBackup(text: string, now: Date): Promise<void> {
  const file = new File(Paths.cache, appBackupFileName(now));
  file.create({ overwrite: true });
  await file.write(text);
  await shareAsync(file.uri, { mimeType, UTI: 'public.json' });
}
