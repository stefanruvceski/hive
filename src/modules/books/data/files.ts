// The only place in Books that touches files: takes a new one in, and keeps it with a small cover in
// Hive's own storage (`kept/books`). They are not in a backup, and "Delete all data" takes them all.
import { Directory, File, FileMode, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { shareAsync } from 'expo-sharing';

import { keptFolder } from '@/lib/kept-files';
import { newId } from '@/utils/ids';

import type { ItemKind } from './schema';
import { comicPages } from '../domain/comic';
import { convert, unpackFb2 } from '../domain/convert';
import { readEpub } from '../domain/epub-read';
import {
  type BookFormat,
  FILE_LIMIT,
  type Format,
  isFormat,
  kindOf,
  sniff,
  textFormat,
  titleFromName,
  WHOLE_FILE_LIMIT,
  zipFormat,
} from '../domain/formats';
import { aboutMobi } from '../domain/mobi';
import { BookError } from '../domain/problems';
import { decodeText } from '../domain/text-encoding';
import { find, parseXml, textOf } from '../domain/xml';
import { BadZipError, type ByteSource, readEntry, readZip } from '../domain/zip';

const folder = () => keptFolder('books');
export const itemFile = (name: string) => new File(folder(), name);

/** What is there, asked once for the whole shelf. */
export const keptNames = (): ReadonlySet<string> =>
  new Set(
    folder()
      .list()
      .map(({ name }) => name),
  );

/** Runs `read` with parts of the file at hand, and always closes it. */
export async function withSource<T>(
  file: File,
  read: (source: ByteSource) => Promise<T>,
): Promise<T> {
  const handle = file.open(FileMode.ReadOnly);
  try {
    return await read({
      size: file.size,
      read: async (offset, length) => {
        handle.offset = offset;
        return handle.readBytes(length);
      },
    });
  } finally {
    handle.close();
  }
}

/** All of it, for the formats that can't be read in parts. */
export async function wholeFile(file: File): Promise<Uint8Array> {
  if (file.size > WHOLE_FILE_LIMIT) throw new BookError('too-large');
  return file.bytes();
}

/** What `convert` reads: the whole book, out of the ZIP an FB2 often comes in. */
export async function bookBytes(file: File, format: BookFormat): Promise<Uint8Array> {
  if (format === 'fb2') {
    const packed = await withSource(file, async (source) => {
      const start = await source.read(0, 4);
      return sniff(start) === 'zip' ? unpackFb2(source) : null;
    });
    if (packed) return packed;
  }
  return wholeFile(file);
}

/** A folder of its own in the cache, gone when `work` is done. */
export async function inTemporaryFolder<T>(work: (folder: Directory) => Promise<T>): Promise<T> {
  const temporary = new Directory(Paths.cache, `books-${newId()}`);
  temporary.create({ intermediates: true, idempotent: true });
  try {
    return await work(temporary);
  } finally {
    if (temporary.exists) temporary.delete();
  }
}

export type NewItem = {
  id: string;
  kind: ItemKind;
  title: string;
  author: string;
  format: Format;
  file: string;
  cover: string | null;
  size: number;
  digest: string;
};

type About = { title: string; author: string; cover: Uint8Array | null };

/** Enough of the start to see what a text is. */
const START = 64 * 1024;
const COVER_LIMIT = 32 * 1024 * 1024;

async function formatOf(source: ByteSource, name: string): Promise<Format> {
  const start = await source.read(0, Math.min(START, source.size));
  const found = sniff(start);
  if (found === null) throw new BookError(source.size === 0 ? 'empty' : 'unknown');
  if (found === 'text') return textFormat(decodeText(start), name);
  if (found !== 'zip') return found;
  const format = zipFormat((await readZip(source)).map((entry) => entry.name));
  if (!format) throw new BookError('unknown');
  return format;
}

const nothing: About = { title: '', author: '', cover: null };

async function aboutBook(file: File, source: ByteSource, format: BookFormat): Promise<About> {
  switch (format) {
    case 'epub': {
      const { title, author, cover } = await readEpub(source);
      // A book with a broken cover is still a book.
      const bytes = cover && (await readEntry(source, cover, COVER_LIMIT).catch(() => null));
      return { title, author, cover: bytes };
    }
    case 'cbz': {
      const [first] = comicPages(await readZip(source));
      return { ...nothing, cover: first ? await readEntry(source, first, COVER_LIMIT) : null };
    }
    case 'mobi':
      return aboutMobi(await wholeFile(file));
    case 'fb2': {
      const { title, author, cover, pictures } = convert('fb2', await bookBytes(file, 'fb2'));
      return { title, author, cover: (cover && pictures.get(cover)?.bytes) || null };
    }
    case 'html': {
      const start = await source.read(0, Math.min(START, source.size));
      return {
        ...nothing,
        title: textOf(find(parseXml(decodeText(start), { html: true }), 'title')),
      };
    }
    case 'opub':
    case 'txt':
    case 'md':
      return nothing;
  }
}

/** The cover inside a book, as large as it is there; null when it has none or it can't be read. */
export async function fullCover({ file, format }: { file: string; format: string }) {
  const book = itemFile(file);
  if (!isFormat(format) || kindOf(format) !== 'book' || !book.exists) return null;
  const { cover } = await withSource(book, (source) =>
    aboutBook(book, source, format as BookFormat),
  ).catch(() => nothing);
  return cover;
}

/** Twice the size it is shown at: enough for every screen, and a few KB each. */
const COVER_WIDTH = 240;

async function smallCopy(uri: string, name: string): Promise<string | null> {
  try {
    const image = await ImageManipulator.manipulate(uri, {
      maxWidth: COVER_WIDTH,
      maxHeight: COVER_WIDTH * 2,
    }).renderAsync();
    const saved = await image
      .saveAsync({ format: SaveFormat.JPEG, compress: 0.8 })
      // The pixels would otherwise stay until JavaScript collects its garbage.
      .finally(() => image.release());
    await new File(saved.uri).move(itemFile(name), { overwrite: true });
    return name;
  } catch {
    // Without a cover the shelf shows the title on a tile.
    return null;
  }
}

const damaged = (error: unknown): unknown =>
  error instanceof BadZipError ? new BookError('damaged') : error;

/**
 * Takes a file in. `known` says which item already is this very file; when that one has lost its file
 * (a backup has none), it gets it back under its own id. The file itself is left alone, and when
 * anything goes wrong nothing stays behind.
 */
export async function takeIn(
  picked: File,
  known: (digest: string) => { id: string; file: string } | null,
): Promise<{ added: NewItem } | { already: string }> {
  // Before the copy, which would fill the phone.
  if (picked.size > FILE_LIMIT) throw new BookError('too-large');
  return inTemporaryFolder(async (temporary) => {
    // The copy has the name people see; the address of a picked file often has only a number.
    await picked.copy(temporary);
    const [file] = temporary.list();
    if (!(file instanceof File)) throw new BookError('unknown');
    if (file.size > FILE_LIMIT) throw new BookError('too-large');
    const digest = await file.digest('SHA-256');
    const already = known(digest);
    if (already && itemFile(already.file).exists) return { already: already.id };

    const id = already?.id ?? newId();
    const { format, about } = await withSource(file, async (source) => {
      const found = await formatOf(source, file.name);
      const isBook = kindOf(found) === 'book';
      return {
        format: found,
        about: isBook ? await aboutBook(file, source, found as BookFormat) : nothing,
      };
    }).catch((error: unknown) => {
      throw damaged(error);
    });

    let picture: File | null = kindOf(format) === 'picture' ? file : null;
    if (about.cover) {
      picture = new File(temporary, 'cover');
      picture.create();
      await picture.write(about.cover);
    }
    const cover = picture && (await smallCopy(picture.uri, `${id}.cover.jpg`));
    if (kindOf(format) === 'picture' && !cover) throw new BookError('damaged');
    const { name, size } = file;
    const kept = `${id}.${format}`;
    await file.move(itemFile(kept));
    return {
      added: {
        id,
        kind: kindOf(format),
        title: about.title.slice(0, 300) || titleFromName(name),
        author: about.author.slice(0, 300),
        format,
        file: kept,
        cover,
        size,
        digest,
      },
    };
  });
}

export function deleteItemFiles(names: readonly (string | null)[]): void {
  for (const name of names) {
    const file = name ? itemFile(name) : null;
    if (file?.exists) file.delete();
  }
}

/** Longer than taking a file in lasts: its row comes last. */
const JUST_MADE_MS = 60 * 60_000;

/** Files nobody on the shelf has: a restore replaced the shelf, or Hive was closed halfway. */
export function deleteStrays(used: ReadonlySet<string>, now: number): void {
  const strays = folder()
    .list()
    .filter((entry): entry is File => entry instanceof File && !used.has(entry.name))
    .filter(({ modificationTime }) => now - (modificationTime ?? 0) > JUST_MADE_MS);
  for (const file of strays) file.delete();
}

/** A name that also stands in an address as it is: Android refuses one with, say, a square bracket. */
const plainName = (name: string) => name.replace(/[^\p{L}\p{M}\p{N} .,()_'-]/gu, ' ');

/** Hands a copy with a readable name to another app. The last one stays: that app may still read it. */
export async function shareItemFile(name: string, readable: string): Promise<void> {
  const shared = new Directory(Paths.cache, 'books-shared');
  if (shared.exists) shared.delete();
  shared.create({ intermediates: true, idempotent: true });
  const copy = new File(shared, plainName(readable));
  await itemFile(name).copy(copy);
  await shareAsync(copy.uri);
}
