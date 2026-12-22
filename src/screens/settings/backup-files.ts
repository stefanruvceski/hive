// The only place in Settings that talks to expo-file-system and expo-sharing: where the all-apps
// backup is written, found again and read. lib/backup/app-backup.ts checks what a file holds.
import { Directory, File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

import {
  appBackupFileName,
  appBackupNamesNewestFirst,
  isAppBackupFileName,
  isSameDayBackup,
  isWholeBackupText,
} from '@/lib/backup/app-backup';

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
 * Writes a backup into the folder as a new file, reads it back, and only then deletes the ones made
 * earlier the same day (and what a failed write left behind). Nothing is ever renamed: Android gives
 * a `content://` folder, where expo-file-system's `rename()` throws. A failed write removes its own
 * partial file and never costs the backup that was already there.
 */
export async function writeBackupToFolder(
  folderUri: string,
  text: string,
  now: Date,
): Promise<void> {
  const folder = new Directory(folderUri);
  const earlier = filesIn(folder).filter((file) => isSameDayBackup(file.name, now));
  const file = folder.createFile(appBackupFileName(now), mimeType);
  try {
    await file.write(text);
    if ((await file.text()) !== text) throw new Error('The backup was not written completely.');
  } catch (error) {
    removeQuietly(file);
    throw error;
  }
  for (const old of earlier) removeQuietly(old);
}

const filesIn = (folder: Directory) =>
  folder.list().filter((entry): entry is File => entry instanceof File);

/** Deletes a file that is only in the way: failing to must not fail the backup itself. */
function removeQuietly(file: File) {
  try {
    file.delete();
  } catch {
    // Left in the folder; the next backup of the day tries again.
  }
}

/** Whether the folder can still be opened (it may be gone, or its permission may have ended). */
export function canOpenFolder(folderUri: string): boolean {
  try {
    new Directory(folderUri).list();
    return true;
  } catch {
    return false;
  }
}

/** Resolves once the screen had a chance to paint, before work that blocks the JS thread. */
export function afterPaint(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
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

/**
 * The text of the newest whole backup in the folder; null when it has none. A file cut short (the
 * app was killed while writing it) is passed over for the one before it; when none is whole, the
 * newest is returned so the reader can say what is wrong with it.
 */
export async function readLatestFromFolder(folderUri: string): Promise<string | null> {
  const files = filesIn(new Directory(folderUri));
  let newest: string | null = null;
  for (const name of appBackupNamesNewestFirst(files.map((file) => file.name))) {
    const file = files.find((f) => f.name === name);
    if (!file) continue;
    const text = await backupText(file);
    if (isWholeBackupText(text)) return text;
    newest ??= text;
  }
  return newest;
}

/** Lets the user pick a file and returns its text; null when they cancel. */
export async function pickBackupText(): Promise<string | null> {
  const picked = await File.pickFileAsync({ mimeTypes: [mimeType, 'text/plain'] });
  return picked.canceled ? null : backupText(picked.result);
}

/** Writes the backup to a temporary file and opens the share sheet (Files, AirDrop, Drive…). */
export async function shareBackup(text: string, now: Date): Promise<void> {
  // Copies shared before are of no use any more, and each is the size of all the data.
  for (const old of filesIn(new Directory(Paths.cache))) {
    if (isAppBackupFileName(old.name)) removeQuietly(old);
  }
  const file = new File(Paths.cache, appBackupFileName(now));
  file.create({ overwrite: true });
  await file.write(text);
  await shareAsync(file.uri, { mimeType, UTI: 'public.json' });
}
