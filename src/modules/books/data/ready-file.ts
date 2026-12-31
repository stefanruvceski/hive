// Makes a file the reader can open from any item on the shelf. What had to be made is in the cache and
// gone after the send.
import { randomUUID } from 'expo-crypto';
import { type Directory, File, FileMode } from 'expo-file-system';
import { type ImageRef, ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { inTemporaryFolder, itemFile, wholeFile, withSource } from './files';
import { comicPages } from '../domain/comic';
import { convert } from '../domain/convert';
import { EpubWriter } from '../domain/epub-write';
import { type BookFormat, isFormat, kindOf, readerName, readsItself } from '../domain/formats';
import { decodePng } from '../domain/png';
import { BookError, StoppedError } from '../domain/problems';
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

/** Lets the screen draw between two long steps. */
const breathe = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const CHAPTERS_AT_ONCE = 5;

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
      const file = await wallpaper(original, folder);
      return send({ file, name: nameFor('opg'), extension: 'opg', type: 'picture' });
    }
    const file = await epub(item, original, format as BookFormat, folder, signal);
    return send({ file, name: nameFor('epub'), extension: 'epub', type: 'book' });
  });
}

/** Writes an EPUB straight to a file as `fill` makes it. */
async function writeEpub(
  { id, title, author }: Item,
  folder: Directory,
  fill: (writer: EpubWriter) => Promise<{ language: string }>,
): Promise<File> {
  const file = new File(folder, 'book.epub');
  file.create();
  const handle = file.open(FileMode.WriteOnly);
  try {
    const writer = new EpubWriter((bytes) => handle.writeBytesSync(bytes));
    const { language } = await fill(writer);
    if (writer.isEmpty) throw new BookError('empty');
    writer.finish({ id: `urn:hive:${id}`, title, author, language });
  } finally {
    handle.close();
  }
  return file;
}

async function epub(
  item: Item,
  original: File,
  format: BookFormat,
  folder: Directory,
  signal?: AbortSignal,
): Promise<File> {
  if (format === 'cbz') return comic(item, original, folder, signal);
  if (format === 'epub' || format === 'opub') return original;
  const bytes = await wholeFile(original);
  await breathe();
  const book = convert(format, bytes);
  await breathe();
  return writeEpub(item, folder, async (writer) => {
    const names = new Map(
      [...book.pictures].map(([name, { bytes: picture, type }]) => [
        name,
        writer.addPicture(picture, type, name === book.cover),
      ]),
    );
    await breathe();
    const chapters = book.chapters((name) => names.get(name) ?? null);
    for (const [index, chapter] of chapters.entries()) {
      // Packing a long book takes seconds: Cancel and the progress must still work.
      if (index % CHAPTERS_AT_ONCE === 0) await breathe();
      if (signal?.aborted) throw new StoppedError();
      writer.addChapter(chapter);
    }
    return { language: book.language };
  });
}

const PAGE_LIMIT = 64 * 1024 * 1024;

/** Saves a changed picture and reads it back. */
async function bytesOf(image: ImageRef, format: SaveFormat): Promise<Uint8Array> {
  const saved = new File((await image.saveAsync({ format, compress: 0.8 })).uri);
  try {
    return await saved.bytes();
  } finally {
    saved.delete();
  }
}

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

/** Large enough to cut the screen's shape out of any picture, small enough for the memory. */
const BEFORE_CROP = 1600;

/** The middle of the picture, as large as the screen. */
async function wallpaper(original: File, folder: Directory): Promise<File> {
  const loaded = await ImageManipulator.manipulate(original.uri, {
    maxWidth: BEFORE_CROP,
    maxHeight: BEFORE_CROP,
  }).renderAsync();
  const scale = Math.max(SCREEN.width / loaded.width, SCREEN.height / loaded.height);
  const width = Math.max(SCREEN.width, Math.round(loaded.width * scale));
  const height = Math.max(SCREEN.height, Math.round(loaded.height * scale));
  const context = ImageManipulator.manipulate(loaded)
    .resize({ width, height })
    .crop({
      originX: Math.floor((width - SCREEN.width) / 2),
      originY: Math.floor((height - SCREEN.height) / 2),
      ...SCREEN,
    });
  const image = await context.renderAsync();
  let png: Uint8Array;
  try {
    png = await bytesOf(image, SaveFormat.PNG);
  } finally {
    for (const one of [image, context, loaded]) one.release();
  }
  await breathe();
  const picture = decodePng(png);
  await breathe();
  const file = new File(folder, 'picture.opg');
  file.create();
  await file.write(makeWallpaper(picture, await original.digest('MD5'), randomUUID()));
  return file;
}
