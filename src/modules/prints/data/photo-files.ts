// The only place in Prints that opens photos (from the photo library, from Files, or shared by
// another app) and keeps the copies.
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { launchImageLibraryAsync } from 'expo-image-picker';

import { newId } from '@/utils/ids';

import { sharedPhotos } from './shared-photos';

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

/** Copies of the first `room` photos. The photos themselves are left as they are. */
async function keep(uris: readonly string[], room: number): Promise<Picked> {
  const chosen = uris.slice(0, room);
  const photos: PickedPhoto[] = [];
  // One after another: nine at once would each hold a whole picture in the memory.
  for (const uri of chosen) {
    try {
      const full = await copyOf(uri, chosen.length === 1 ? ALONE : SHARED);
      const preview = await copyOf(full.uri, PREVIEW);
      const { width, height } = full;
      photos.push({ id: newId(), uri: full.uri, preview: preview.uri, width, height });
    } catch {
      // Counted in `leftOut`: the others are still good.
    }
  }
  return { photos, leftOut: uris.length - photos.length };
}

/**
 * Lets the user pick up to `room` photos in the phone's own photo picker, which needs no permission:
 * Hive only gets what they tap. Null when they cancel.
 */
export async function pickPhotos(room: number): Promise<Picked | null> {
  const picked = await launchImageLibraryAsync({
    mediaTypes: 'images',
    allowsMultipleSelection: true,
    selectionLimit: room,
    // Filled in the order they are tapped, where the phone's picker can tell (Android 13 cannot).
    orderedSelection: true,
  });
  if (picked.canceled) return null;
  const uris = picked.assets.map(({ uri }) => uri);
  try {
    return await keep(uris, room);
  } finally {
    // The picker hands over whole files in Hive's cache. Anything else is not Hive's to delete.
    remove(uris.filter((uri) => uri.startsWith('file:')));
  }
}

/** The same from Files, for pictures that are not in the photo library. */
export async function pickPhotoFiles(room: number): Promise<Picked | null> {
  const picked = await File.pickFileAsync({ mimeTypes: ['image/*'], multipleFiles: true });
  if (picked.canceled) return null;
  return keep(
    picked.result.map(({ uri }) => uri),
    room,
  );
}

/** The photos another app shared; null when they are no longer there. */
export async function openSharedPhotos(share: string, room: number): Promise<Picked | null> {
  const uris = sharedPhotos(share);
  return uris && keep(uris, room);
}

function remove(uris: readonly string[]): void {
  for (const uri of uris) {
    const file = new File(uri);
    if (file.exists) file.delete();
  }
}

/** The copies are only needed while their screen is open. */
export function forgetPhotos(photos: readonly PickedPhoto[]): void {
  remove(photos.flatMap(({ uri, preview }) => [uri, preview]));
}
