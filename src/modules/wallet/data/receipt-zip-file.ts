// The only place in Wallet that talks to expo-file-system: the receipts ZIP is written into a
// folder the user picks on the phone. The bytes themselves come from domain/receipt-export.ts.
import { Directory, File } from 'expo-file-system';

const mimeType = 'application/zip';

/** The pickers reject both when the user backs out and when something breaks. */
const wasCancelled = (error: unknown) =>
  /cancel/i.test(error instanceof Error ? `${error.name} ${error.message}` : String(error));

/** Lets the user pick a folder; null when they cancel, an error when the picker itself fails. */
export async function pickZipFolder(): Promise<Directory | null> {
  try {
    return await Directory.pickDirectoryAsync();
  } catch (error) {
    if (wasCancelled(error)) return null;
    throw error;
  }
}

/** Writes the ZIP into the folder, replacing one of the same name. Returns the folder's name. */
export async function saveZip(folder: Directory, name: string, bytes: Uint8Array): Promise<string> {
  for (const entry of folder.list())
    if (entry instanceof File && entry.name === name) entry.delete();
  const file = folder.createFile(name, mimeType);
  try {
    await file.write(bytes);
  } catch (error) {
    // Half a ZIP would look like a good one.
    file.delete();
    throw error;
  }
  return folder.name;
}
