// Makes a file the reader can open from any item on the shelf. What had to be made is in the cache and
// gone after the send.
import { randomUUID } from 'expo-crypto';
import { type Directory, File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { writeEpubFile } from '@/lib/epub-file';
import { breathe, StoppedError } from '@/utils/breathe';
import type { EpubWriter } from '@/utils/epub-write';

import { bookBytes, inTemporaryFolder, itemFile, withSource } from './files';
import { bytesOf, middleOf } from './pixels';
import { comicPages } from '../domain/comic';
import { convert } from '../domain/convert';
import { type BookFormat, isFormat, kindOf, readerName, readsItself } from '../domain/formats';
import { BookError } from '../domain/problems';
import { makeWallpaper, SCREEN } from '../domain/wallpaper';
import { readEntry, readZip } from '../domain/zip';

export type Item = { id: string; title: string; author: string; format: string; file: string };

export type ReadyFile = {
  file: File;
  /** What it is called on the reader. */
  name: string;
  extension: 'epub' | 'opub' | 'opg';
  type: 'book' | 'picture';
};

/** Gives `send` the file to send, made for this one time when the item is in another format. */
export async function withReadyFile<T>(
  item: Item,
  send: (ready: ReadyFile) => Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  const { format } = item;
  const original = itemFile(item.file);
  if (!isFormat(format) || !original.exists) throw new BookError('unknown');
  const nameFor = (extension: ReadyFile['extension']) =>
    readerName(item.title, item.author, extension);
  if (readsItself(format)) {
    const extension = format === 'opub' ? 'opub' : 'epub';
    return send({ file: original, name: nameFor(extension), extension, type: 'book' });
  }
  return inTemporaryFolder(async (folder) => {
    if (kindOf(format) === 'picture') {
      const file = await wallpaper(original, folder, signal);
      return send({ file, name: nameFor('opg'), extension: 'opg', type: 'picture' });
    }
    const file = await epub(item, original, format as BookFormat, folder, signal);
    return send({ file, name: nameFor('epub'), extension: 'epub', type: 'book' });
  });
}

/** The book as the reader gets it; one with nothing in it is refused. */
const writeEpub = (
  { id, title, author }: Item,
  folder: Directory,
  fill: (writer: EpubWriter) => Promise<{ language: string }>,
): Promise<File> =>
  writeEpubFile(
    new File(folder, 'book.epub'),
    { id: `urn:hive:${id}`, title, author },
    async (writer) => {
      const more = await fill(writer);
      if (writer.isEmpty) throw new BookError('empty');
      return more;
    },
  );

async function epub(
  item: Item,
  original: File,
  format: BookFormat,
  folder: Directory,
  signal?: AbortSignal,
): Promise<File> {
  if (format === 'cbz') return comic(item, original, folder, signal);
  if (format === 'epub' || format === 'opub') return original;
  const bytes = await bookBytes(original, format);
  await breathe(signal);
  const book = convert(format, bytes);
  await breathe(signal);
  return writeEpub(item, folder, async (writer) => {
    const names = new Map(
      [...book.pictures].map(([name, { bytes: picture, type }]) => [
        name,
        writer.addPicture(picture, type, name === book.cover),
      ]),
    );
    await breathe(signal);
    // Packing a long book takes seconds.
    for (const chapter of book.chapters((name) => names.get(name) ?? null)) {
      await breathe(signal);
      writer.addChapter(chapter);
    }
    return { language: book.language };
  });
}

const PAGE_LIMIT = 64 * 1024 * 1024;

/** Page by page, each made as large as the screen: a tenth of the size, and nothing lost on it. */
async function comic(
  item: Item,
  original: File,
  folder: Directory,
  signal?: AbortSignal,
): Promise<File> {
  return withSource(original, async (source) => {
    const pages = comicPages(await readZip(source));
    return writeEpub(item, folder, async (writer) => {
      for (const [index, entry] of pages.entries()) {
        if (signal?.aborted) throw new StoppedError();
        const page = new File(folder, 'page');
        page.create({ overwrite: true });
        await page.write(await readEntry(source, entry, PAGE_LIMIT));
        const image = await ImageManipulator.manipulate(page.uri, {
          maxWidth: SCREEN.width,
          maxHeight: SCREEN.height,
        }).renderAsync();
        try {
          const picture = await bytesOf(image, SaveFormat.JPEG);
          const name = writer.addPicture(picture, 'jpg', index === 0);
          writer.addChapter({
            title: null,
            body: `<p class="page"><img src="${name}" alt=""/></p>`,
          });
        } finally {
          image.release();
        }
      }
      return { language: '' };
    });
  });
}

/** The middle of the picture, as large as the screen. */
async function wallpaper(original: File, folder: Directory, signal?: AbortSignal): Promise<File> {
  const picture = await middleOf(original.uri, SCREEN, () => breathe(signal));
  await breathe(signal);
  const file = new File(folder, 'picture.opg');
  file.create();
  await file.write(makeWallpaper(picture, await original.digest('MD5'), randomUUID()));
  return file;
}
