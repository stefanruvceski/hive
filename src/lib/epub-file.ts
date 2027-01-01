// Writes an EPUB straight to storage while it is being made, so its size costs no memory.
import { type File, FileMode } from 'expo-file-system';

import { type EpubAbout, EpubWriter } from '@/utils/epub-write';

/** `fill` adds what is in the book, and may say more about it at the end. Gives `file` back. */
export async function writeEpubFile(
  file: File,
  about: EpubAbout,
  fill: (writer: EpubWriter) => Promise<Partial<EpubAbout> | void>,
): Promise<File> {
  file.create({ intermediates: true, overwrite: true });
  const handle = file.open(FileMode.WriteOnly);
  try {
    const writer = new EpubWriter((bytes) => handle.writeBytesSync(bytes));
    const more = await fill(writer);
    writer.finish({ ...about, ...more });
  } finally {
    handle.close();
  }
  return file;
}
