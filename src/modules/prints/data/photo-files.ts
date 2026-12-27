// The only place in Prints that opens, cuts and saves pictures.
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import type { cropRect } from '../domain/crop';
import type { Page } from '../domain/papers';

/** Upright (a phone stores a turned photo with a note to turn it back), in the cache. */
export type PickedPhoto = { uri: string; width: number; height: number };

/** Twice what the largest paper needs, so zooming in stays sharp without filling the memory. */
const LONGEST_SIDE = 4096;
const QUALITY = 0.95;

/** Lets the user pick a photo; null when they cancel. */
export async function pickPhoto(): Promise<PickedPhoto | null> {
  const picked = await File.pickFileAsync({ mimeTypes: ['image/*'] });
  if (picked.canceled) return null;
  // Made smaller while it is read: a 200-megapixel photo would not fit in the memory.
  const upright = await ImageManipulator.manipulate(picked.result.uri, {
    maxWidth: LONGEST_SIDE,
    maxHeight: LONGEST_SIDE,
  }).renderAsync();
  const { uri, width, height } = await upright.saveAsync({
    format: SaveFormat.JPEG,
    compress: QUALITY,
  });
  return { uri, width, height };
}

/** The bytes to print: the chosen part at the page's size. `sideways` turns it for a wide photo. */
export async function renderPage(
  photo: PickedPhoto,
  rect: ReturnType<typeof cropRect>,
  page: Page,
  sideways: boolean,
): Promise<Uint8Array> {
  const context = ImageManipulator.manipulate(photo.uri)
    .crop(rect)
    .resize({ width: page.width, height: page.height });
  if (sideways) context.rotate(90);
  const rendered = await context.renderAsync();
  const { uri } = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: QUALITY });
  const file = new File(uri);
  try {
    return await file.bytes();
  } finally {
    file.delete();
  }
}

/** The picked copy is only needed while its screen is open. */
export function forgetPhoto(photo: PickedPhoto): void {
  const file = new File(photo.uri);
  if (file.exists) file.delete();
}
