// Which files the shelf takes, and what Hive does with each on the way to the reader. A name can lie,
// so the bytes decide. Pure; tested in formats.test.ts.
import type { ItemKind } from '../data/schema';

export const bookFormats = ['epub', 'opub', 'txt', 'md', 'html', 'fb2', 'cbz', 'mobi'] as const;
export const pictureFormats = ['jpg', 'png', 'webp', 'gif', 'bmp', 'heic'] as const;
export type BookFormat = (typeof bookFormats)[number];
export type PictureFormat = (typeof pictureFormats)[number];
export type Format = BookFormat | PictureFormat;

/** What each is called on the shelf. */
export const formatNames = {
  epub: 'EPUB',
  opub: 'OPUB',
  txt: 'Text',
  md: 'Markdown',
  html: 'HTML',
  fb2: 'FB2',
  cbz: 'Comic',
  mobi: 'Kindle',
  jpg: 'Picture',
  png: 'Picture',
  webp: 'Picture',
  gif: 'Picture',
  bmp: 'Picture',
  heic: 'Picture',
} satisfies Record<Format, string>;

const within = <T extends string>(all: readonly T[], value: string): value is T =>
  (all as readonly string[]).includes(value);

export const isFormat = (value: string): value is Format =>
  within(bookFormats, value) || within(pictureFormats, value);

export const kindOf = (format: Format): ItemKind =>
  within(pictureFormats, format) ? 'picture' : 'book';

/** The reader opens these itself; everything else is turned into one of them first. */
export const readsItself = (format: Format): boolean => format === 'epub' || format === 'opub';

/** Read from storage as a whole, so they may not be larger than this. */
export const WHOLE_FILE_LIMIT = 64 * 1024 * 1024;
/** Larger than any book: a video by mistake. */
export const FILE_LIMIT = 1024 * 1024 * 1024;

const startsWith = (bytes: Uint8Array, at: number, text: string): boolean =>
  [...text].every((letter, index) => bytes[at + index] === letter.charCodeAt(0));

const ascii = (bytes: Uint8Array, at: number, length: number) =>
  String.fromCharCode(...bytes.subarray(at, at + length));

/** What the first bytes say. `zip` needs a look inside, `text` a look at the words. */
export type Sniffed = PictureFormat | 'mobi' | 'zip' | 'opub' | 'text' | null;

export function sniff(bytes: Uint8Array): Sniffed {
  if (startsWith(bytes, 0, 'PK\u0003\u0004')) return 'zip';
  if (startsWith(bytes, 60, 'BOOKMOBI')) return 'mobi';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  if (bytes[0] === 0x89 && startsWith(bytes, 1, 'PNG')) return 'png';
  if (startsWith(bytes, 0, 'GIF8')) return 'gif';
  if (startsWith(bytes, 0, 'RIFF') && startsWith(bytes, 8, 'WEBP')) return 'webp';
  if (startsWith(bytes, 0, 'BM') && bytes[6] === 0 && bytes[7] === 0) return 'bmp';
  // What phones take photos in.
  if (startsWith(bytes, 4, 'ftyp') && /^(?:hei|hev|mif1|avif)/.test(ascii(bytes, 8, 4)))
    return 'heic';
  if (isOpub(bytes)) return 'opub';
  // UTF-16 has a zero in every other byte, and says so first.
  const utf16 =
    (bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff);
  if (bytes.length > 0 && !startsWith(bytes, 0, '%PDF') && (utf16 || !bytes.includes(0))) {
    return 'text';
  }
  return null;
}

/** BOOX's own book format: its first table starts with `BFPE`. */
function isOpub(bytes: Uint8Array): boolean {
  if (bytes.length < 16) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const root = view.getUint32(0, true);
  if (root + 4 > bytes.length) return false;
  const table = root - view.getInt32(root, true);
  if (table < 4 || table + 6 > bytes.length) return false;
  return startsWith(bytes, root + view.getUint16(table + 4, true), 'BFPE');
}

const extensionOf = (name: string) => /\.([a-z\d]+)$/i.exec(name)?.[1]?.toLowerCase() ?? '';

/**
 * What a text starts with, after an XML declaration and any comments. Step by step: one expression for
 * all of it takes forever on a file with many comments.
 */
function firstTag(text: string): string {
  let at = 0;
  for (;;) {
    while (/\s/.test(text[at] ?? '')) at += 1;
    const end = text.startsWith('<?', at)
      ? text.indexOf('>', at)
      : text.startsWith('<!--', at)
        ? text.indexOf('-->', at)
        : -1;
    if (end < 0) return text.slice(at, at + 32);
    at = text.indexOf('>', end) + 1;
  }
}

/** Which kind of text it is: what it starts with, then its name. */
export function textFormat(start: string, name: string): BookFormat {
  if (/<fictionbook[\s>]/i.test(start)) return 'fb2';
  if (/^<(?:!doctype html|html|head|body)\b/i.test(firstTag(start))) return 'html';
  const extension = extensionOf(name);
  if (extension === 'md' || extension === 'markdown') return 'md';
  if (extension === 'html' || extension === 'htm' || extension === 'xhtml') return 'html';
  return 'txt';
}

const PICTURE = /\.(?:jpe?g|png|webp|gif|bmp)$/i;
export const isPictureName = (name: string): boolean =>
  PICTURE.test(name) && !/(?:^|\/)(?:\.|__MACOSX\/)/.test(name);

/** Which kind of book a ZIP is, by the names in it; null for any other ZIP. */
export function zipFormat(names: readonly string[]): BookFormat | null {
  if (names.includes('META-INF/container.xml')) return 'epub';
  if (names.length === 1 && /\.fb2$/i.test(names[0] ?? '')) return 'fb2';
  const pictures = names.filter(isPictureName).length;
  return pictures > 0 && pictures >= names.length / 2 ? 'cbz' : null;
}

/** "Moby Dick (Melville)_v2.epub" → a title until the book says better. */
export function titleFromName(name: string): string {
  const title = name
    .replace(/(?:\.fb2)?\.[a-z\d]{1,5}$/i, '')
    .replace(/[_+]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return title || 'Untitled';
}

const MAX_BYTES = 120;

/** What the file is called on the reader: title and author, only what every file system takes. */
export function readerName(title: string, author: string, extension: string): string {
  const clean = [title, author]
    .filter(Boolean)
    .join(' - ')
    .replace(/[\\/:*?"<>|%\u0000-\u001f\u007f-\u009f]/g, ' ')
    // Half of a letter, from a badly made book: no file system takes it.
    .replace(/[\ud800-\udfff]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Counted in bytes, and never through the middle of a letter.
  let name = '';
  let size = 0;
  for (const letter of clean) {
    size += new TextEncoder().encode(letter).length;
    if (size > MAX_BYTES) break;
    name += letter;
  }
  return `${name.replace(/^[.\s]+|[.\s]+$/g, '') || 'Book'}.${extension}`;
}
