// The only place in Wallet that talks to expo-file-system: the receipts ZIP is written into a
// folder the user picks on the phone. The bytes themselves come from domain/receipt-export.ts.
import { Directory, File } from 'expo-file-system';

const mimeType = 'application/zip';

/**
 * Lets the user pick a folder and writes the ZIP there, replacing one of the same name. Returns the
 * folder's name, or null when they cancel the picker.
 */
export async function saveZipToPickedFolder(
  bytes: Uint8Array,
  name: string,
): Promise<{ folder: string } | null> {
  let folder: Directory;
  try {
    folder = await Directory.pickDirectoryAsync();
  } catch {
    return null;
  }
  for (const entry of folder.list())
    if (entry instanceof File && entry.name === name) entry.delete();
  const file = folder.createFile(name, mimeType);
  await file.write(bytes);
  return { folder: folder.name };
}
