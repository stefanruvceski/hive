// The pixels of a picture on the phone, for drawing with them in JavaScript.
import { File } from 'expo-file-system';
import { type ImageRef, ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { decodePng, type GreyPicture } from '../domain/png';

/** Saves a changed picture and reads it back. */
export async function bytesOf(image: ImageRef, format: SaveFormat): Promise<Uint8Array> {
  const saved = new File((await image.saveAsync({ format, compress: 0.8 })).uri);
  try {
    return await saved.bytes();
  } finally {
    saved.delete();
  }
}

/** Large enough to cut any shape out of any picture, small enough for the memory. */
const BEFORE_CROP = 1600;

/** The middle of the picture, as large as `size`; `between` runs between the phone's work and ours. */
export async function middleOf(
  uri: string,
  size: { width: number; height: number },
  between: () => Promise<void>,
): Promise<GreyPicture> {
  const loaded = await ImageManipulator.manipulate(uri, {
    maxWidth: BEFORE_CROP,
    maxHeight: BEFORE_CROP,
  }).renderAsync();
  const scale = Math.max(size.width / loaded.width, size.height / loaded.height);
  const width = Math.max(size.width, Math.round(loaded.width * scale));
  const height = Math.max(size.height, Math.round(loaded.height * scale));
  const context = ImageManipulator.manipulate(loaded)
    .resize({ width, height })
    .crop({
      originX: Math.floor((width - size.width) / 2),
      originY: Math.floor((height - size.height) / 2),
      ...size,
    });
  const image = await context.renderAsync();
  let png: Uint8Array;
  try {
    png = await bytesOf(image, SaveFormat.PNG);
  } finally {
    for (const one of [image, context, loaded]) one.release();
  }
  await between();
  return decodePng(png);
}
