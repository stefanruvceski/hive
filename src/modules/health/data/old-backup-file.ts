import { File } from 'expo-file-system';

/** Years of history are a few megabytes; more is some other file. */
const MAX_BYTES = 60 * 1024 * 1024;

/** Lets the user pick the old app's backup and returns its text; null when they cancel. */
export async function pickOldBackup(): Promise<string | null> {
  const picked = await File.pickFileAsync({ mimeTypes: ['application/json', 'text/plain'] });
  if (picked.canceled) return null;
  if (picked.result.size > MAX_BYTES) throw new Error('This file is too large.');
  return picked.result.text();
}
