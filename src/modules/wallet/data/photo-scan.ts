// The only place in Wallet that opens a picture and reads the code in it. It never leaves the phone.
import { type BarcodeType, scanFromURLAsync } from 'expo-camera';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { type PhotoCode, photoCode } from '../domain/photo-code';

/** Bytes. A screenshot is smaller and is read as it is: a copy would only take more time. */
const SMALL_FILE = 1_000_000;

/**
 * Pixels of the longest side of the copy a camera photo is read from. Whole, 50 megapixels take
 * 200 MB of memory; most codes are read in the first copy, a receipt far from the camera needs the
 * second.
 */
const COPIES = [2048, 4096];
const QUALITY = 0.9;

async function readCopy(uri: string, longest: number, types: BarcodeType[]) {
  // Made smaller while it is read, so the whole photo is never in the memory.
  const context = ImageManipulator.manipulate(uri, { maxWidth: longest, maxHeight: longest });
  const image = await context.renderAsync();
  // The pixels would otherwise stay until JavaScript collects its garbage.
  const saved = await image
    .saveAsync({ format: SaveFormat.JPEG, compress: QUALITY })
    .finally(() => {
      image.release();
      context.release();
    });
  const copy = new File(saved.uri);
  try {
    return photoCode(await scanFromURLAsync(copy.uri, types));
  } finally {
    if (copy.exists) copy.delete();
  }
}

/**
 * Lets the user pick a picture and reads the code in it: null when they cancel, `code` null when
 * the picture shows none. Rejects when the picture cannot be opened.
 */
export async function scanPhoto(
  barcodeTypes: readonly BarcodeType[],
): Promise<{ code: PhotoCode | null } | null> {
  const picked = await File.pickFileAsync({ mimeTypes: ['image/*'] });
  if (picked.canceled) return null;
  const { uri, size } = picked.result;
  const types = [...barcodeTypes];
  // 0 is a size the phone does not know.
  if (size > 0 && size <= SMALL_FILE) {
    return { code: photoCode(await scanFromURLAsync(uri, types)) };
  }
  for (const longest of COPIES) {
    const code = await readCopy(uri, longest, types);
    if (code) return { code };
  }
  return { code: null };
}
