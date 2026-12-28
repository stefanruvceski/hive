// The only place in Prints that keeps pictures of prints. Two files each: the page exactly as the
// printer got it, to print it again, and what stayed on the paper, to look at.
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { shareAsync } from 'expo-sharing';

import { keptFolder } from '@/lib/kept-files';

import type { Finish, PaperId } from './schema';
import { pageFor, visibleOf } from '../domain/papers';

const PAGE = '.page.jpg';
const VIEW = '.view.jpg';
const QUALITY = 0.9;

const folder = () => keptFolder('prints');
const pageFile = (id: string) => new File(folder(), `${id}${PAGE}`);
const viewFile = (id: string) => new File(folder(), `${id}${VIEW}`);

type Printed = { paper: PaperId; finish: Finish; sideways: boolean };

/** Keeps the page of a print, and draws what stays on the paper from it, the right way up. */
export async function keepPicture(id: string, page: Uint8Array, printed: Printed): Promise<void> {
  const file = pageFile(id);
  file.create({ overwrite: true });
  await file.write(page);
  const { x, y, width, height } = visibleOf(pageFor(printed.paper, printed.finish));
  const context = ImageManipulator.manipulate(file.uri).crop({
    originX: x,
    originY: y,
    width,
    height,
  });
  // The painter turns a sheet on its side a quarter clockwise for the printer.
  if (printed.sideways) context.rotate(-90);
  const image = await context.renderAsync();
  // The pixels would otherwise stay until JavaScript collects its garbage.
  const picture = await image
    .saveAsync({ format: SaveFormat.JPEG, compress: QUALITY })
    .finally(() => {
      image.release();
      context.release();
    });
  await new File(picture.uri).move(viewFile(id), { overwrite: true });
}

/** Where the picture of every print that still has one is, by the print's id. */
export function keptPictures(): ReadonlyMap<string, string> {
  const pictures = folder()
    .list()
    .filter(({ name }) => name.endsWith(VIEW));
  return new Map(pictures.map(({ name, uri }) => [name.slice(0, -VIEW.length), uri]));
}

/** The page to send again; null when the picture is gone. */
export async function pageOf(id: string): Promise<Uint8Array | null> {
  const file = pageFile(id);
  return file.exists ? file.bytes() : null;
}

export function deletePictures(ids: readonly string[]): void {
  for (const id of ids) {
    for (const file of [pageFile(id), viewFile(id)]) if (file.exists) file.delete();
  }
}

/** Every print with a file here, also one whose picture was never finished. */
export const printsWithFiles = (): string[] => [
  ...new Set(
    folder()
      .list()
      .map(({ name }) => name.replace(/\.(page|view)\.jpg$/, '')),
  ),
];

/** Hands the picture to another app. */
export async function sharePicture(id: string): Promise<void> {
  await shareAsync(viewFile(id).uri, { mimeType: 'image/jpeg', UTI: 'public.jpeg' });
}
