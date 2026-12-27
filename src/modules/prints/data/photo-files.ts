// The only place in Prints that opens the photo library and keeps the picked copies.
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { newId } from '@/utils/ids';

/**
 * A photo the user picked, upright (a phone stores a turned photo with a note to turn it back), in
 * the cache. `preview` is a small copy for the screen.
 */
export type PickedPhoto = {
  id: string;
  uri: string;
  preview: string;
  width: number;
  height: number;
};

/** Pixels of the longest side. One photo can fill the sheet; several share it, and the memory. */
const ALONE = 4096;
const SHARED = 2400;
const PREVIEW = 1200;
const QUALITY = 0.95;

async function copyOf(uri: string, longest: number) {
  // Made smaller while it is read: a 200-megapixel photo would not fit in the memory.
  const upright = await ImageManipulator.manipulate(uri, {
    maxWidth: longest,
    maxHeight: longest,
  }).renderAsync();
  return upright.saveAsync({ format: SaveFormat.JPEG, compress: QUALITY });
}

export type Picked = {
  photos: PickedPhoto[];
  /** How many could not be opened, or were more than there is room for. */
  leftOut: number;
};

/** Lets the user pick up to `room` photos; null when they cancel. */
export async function pickPhotos(room: number): Promise<Picked | null> {
  const picked = await File.pickFileAsync({ mimeTypes: ['image/*'], multipleFiles: true });
  if (picked.canceled) return null;
  const chosen = picked.result.slice(0, room);
  const photos: PickedPhoto[] = [];
  // One after another: nine at once would each hold a whole picture in the memory.
  for (const { uri } of chosen) {
    try {
      const full = await copyOf(uri, chosen.length === 1 ? ALONE : SHARED);
      const preview = await copyOf(full.uri, PREVIEW);
      const { width, height } = full;
      photos.push({ id: newId(), uri: full.uri, preview: preview.uri, width, height });
    } catch {
      // Counted in `leftOut`: the others are still good.
    }
  }
  return { photos, leftOut: picked.result.length - photos.length };
}

/** The copies are only needed while their screen is open. */
export function forgetPhotos(photos: readonly PickedPhoto[]): void {
  for (const { uri, preview } of photos) {
    for (const file of [new File(uri), new File(preview)]) if (file.exists) file.delete();
  }
}
