// Kindle books without copy protection: the older MOBI and the newer AZW3 (KF8). Written from the public
// description of the format (wiki.mobileread.com/wiki/MOBI). Pure; tested in mobi.test.ts with books made by Calibre.
import type { PictureType } from '@/utils/epub-write';

import type { Converted, Picture } from './convert';
import { toChapters } from './html-chapters';
import { BookError } from './problems';
import { decodePage } from './text-encoding';
import { parseXml } from './xml';

const NONE = 0xffffffff;
const TEXT_LIMIT = 64 * 1024 * 1024;

class Records {
  private readonly view: DataView;
  private readonly offsets: number[];

  constructor(private readonly bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (bytes.length < 80) throw new BookError('damaged');
    const count = this.view.getUint16(76);
    if (count === 0 || 78 + count * 8 > bytes.length) throw new BookError('damaged');
    this.offsets = Array.from({ length: count }, (_, index) => this.view.getUint32(78 + index * 8));
    this.offsets.push(bytes.length);
  }

  /** Empty when there is no such record. */
  get(index: number): Uint8Array {
    const start = this.offsets[index] ?? 0;
    const end = this.offsets[index + 1] ?? 0;
    return end > start && end <= this.bytes.length && start > 0
      ? this.bytes.subarray(start, end)
      : new Uint8Array();
  }
}

const viewOf = (bytes: Uint8Array) =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
const ascii = (bytes: Uint8Array, at: number, length: number) =>
  String.fromCharCode(...bytes.subarray(at, at + length));

type Header = {
  packing: number;
  textRecords: number;
  utf8: boolean;
  version: number;
  firstPicture: number;
  /** What follows the text in each record. */
  trailers: number;
  flows: number;
  title: string;
  extra: ReadonlyMap<number, Uint8Array>;
};

function headerOf(record: Uint8Array): Header {
  if (record.length < 132 || ascii(record, 16, 4) !== 'MOBI') throw new BookError('damaged');
  const view = viewOf(record);
  if (view.getUint16(12) !== 0) throw new BookError('protected');
  const length = view.getUint32(20);
  const utf8 = view.getUint32(28) === 65001;
  const version = view.getUint32(36);
  const titleAt = view.getUint32(84);
  const title = record.subarray(titleAt, titleAt + Math.min(view.getUint32(88), 1024));
  return {
    packing: view.getUint16(0),
    textRecords: view.getUint16(8),
    utf8,
    version,
    firstPicture: view.getUint32(108),
    trailers: length >= 0xe4 && record.length >= 244 ? view.getUint16(242) : 0,
    flows: version >= 8 && record.length >= 196 ? view.getUint32(192) : NONE,
    title: decode(title, utf8),
    extra: view.getUint32(128) & 0x40 ? extraOf(record, 16 + length) : new Map(),
  };
}

/** Author, cover and the like (the EXTH block). */
function extraOf(record: Uint8Array, start: number): Map<number, Uint8Array> {
  const all = new Map<number, Uint8Array>();
  if (start + 12 > record.length || ascii(record, start, 4) !== 'EXTH') return all;
  const view = viewOf(record);
  let at = start + 12;
  for (let left = view.getUint32(start + 8); left > 0 && at + 8 <= record.length; left -= 1) {
    const type = view.getUint32(at);
    const size = view.getUint32(at + 4);
    if (size < 8 || at + size > record.length) break;
    if (!all.has(type)) all.set(type, record.subarray(at + 8, at + size));
    at += size;
  }
  return all;
}

const decode = (bytes: Uint8Array, utf8: boolean) =>
  utf8 ? new TextDecoder().decode(bytes) : decodePage(bytes, 1252);

/** How many bytes at the end of a text record are not text. */
function trailerSize(record: Uint8Array, flags: number): number {
  let size = 0;
  for (let bits = flags >> 1; bits > 0; bits >>= 1) {
    if (!(bits & 1)) continue;
    // A number written backwards, seven bits at a time; the first byte is marked.
    let value = 0;
    for (let step = 0; step < 4; step += 1) {
      const byte = record[record.length - size - 1 - step] ?? 0x80;
      value |= (byte & 0x7f) << (7 * step);
      if (byte & 0x80) break;
    }
    size += value;
  }
  if (flags & 1) size += ((record[record.length - size - 1] ?? 0) & 3) + 1;
  return Math.min(size, record.length);
}

/** PalmDOC: letters, runs of letters, and "the same as so many letters back". */
export function unpackPalmDoc(packed: Uint8Array): Uint8Array {
  // A record is 4 KB of text; the room grows only for a file that says otherwise.
  let out = new Uint8Array(8192);
  let size = 0;
  const put = (byte: number) => {
    if (size === out.length) {
      if (size >= 1024 * 1024) throw new BookError('damaged');
      const larger = new Uint8Array(size * 2);
      larger.set(out);
      out = larger;
    }
    out[size] = byte;
    size += 1;
  };
  for (let at = 0; at < packed.length;) {
    const byte = packed[at] ?? 0;
    at += 1;
    if (byte >= 1 && byte <= 8) {
      for (let left = byte; left > 0 && at < packed.length; left -= 1, at += 1)
        put(packed[at] ?? 0);
    } else if (byte < 0x80) {
      put(byte);
    } else if (byte >= 0xc0) {
      put(0x20);
      put(byte ^ 0x80);
    } else {
      const pair = (byte << 8) | (packed[at] ?? 0);
      at += 1;
      const back = (pair >> 3) & 0x7ff;
      if (back === 0 || back > size) throw new BookError('damaged');
      for (let left = (pair & 7) + 3; left > 0; left -= 1) put(out[size - back] ?? 0);
    }
  }
  return out.subarray(0, size);
}

/** 1 is not packed, 2 is PalmDOC; the third way (HUFF/CDIC) is only in books from Amazon itself. */
const isReadable = ({ packing }: Header) => packing === 1 || packing === 2;

function textBytes(records: Records, header: Header): Uint8Array {
  if (!isReadable(header)) throw new BookError('packing');
  const pieces: Uint8Array[] = [];
  let size = 0;
  for (let index = 1; index <= header.textRecords; index += 1) {
    const record = records.get(index);
    const packed = record.subarray(0, record.length - trailerSize(record, header.trailers));
    const piece = header.packing === 2 ? unpackPalmDoc(packed) : packed;
    pieces.push(piece);
    size += piece.length;
    if (size > TEXT_LIMIT) throw new BookError('too-large');
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const piece of pieces) {
    all.set(piece, at);
    at += piece.length;
  }
  return all;
}

/** An AZW3 keeps styles and drawings behind the text; the text is the first part. */
function firstFlow(records: Records, header: Header, bytes: Uint8Array): Uint8Array {
  const table = header.flows === NONE ? new Uint8Array() : records.get(header.flows);
  if (table.length < 20 || ascii(table, 0, 4) !== 'FDST') return bytes;
  const view = viewOf(table);
  return bytes.subarray(view.getUint32(12), view.getUint32(16));
}

/**
 * An AZW3 stores each page as a frame, `<html>…</html>`, and then what belongs in it. Put back in
 * front of the frame's end; the order of the text is the same.
 */
function joinFrames(html: string): string {
  return html
    .split(/(?=<\?xml|<!DOCTYPE html|<html[\s>])/i)
    .map((piece) => {
      const end = piece.search(/<\/body>\s*<\/html>/i);
      if (end < 0) return piece;
      const [frameEnd = ''] = /<\/body>\s*<\/html>/i.exec(piece) ?? [];
      return `${piece.slice(0, end)}${piece.slice(end + frameEnd.length)}<pagebreak></pagebreak>`;
    })
    .join('');
}

const pictureTypes: readonly [PictureType, readonly number[]][] = [
  ['jpg', [0xff, 0xd8, 0xff]],
  ['png', [0x89, 0x50, 0x4e, 0x47]],
  ['gif', [0x47, 0x49, 0x46, 0x38]],
];

const extraText = ({ extra, utf8 }: Header, type: number) => {
  const value = extra.get(type);
  return value ? decode(value, utf8).trim() : '';
};
const titleOf = (header: Header) => extraText(header, 503) || header.title.trim();
/** Pictures are counted from 1. */
const coverNumber = ({ extra }: Header): number | null => {
  const at = extra.get(201);
  return at?.length === 4 ? viewOf(at).getUint32(0) + 1 : null;
};

function pictureOf(records: Records, header: Header, number: number): Picture | null {
  if (number < 1 || header.firstPicture === NONE) return null;
  const data = records.get(header.firstPicture + number - 1);
  const type = pictureTypes.find(([, magic]) => magic.every((byte, at) => data[at] === byte))?.[0];
  return type ? { bytes: data, type } : null;
}

/** Only what the shelf shows, without unpacking the text. Throws for a book Hive could never read. */
export function aboutMobi(bytes: Uint8Array) {
  const records = new Records(bytes);
  const header = headerOf(records.get(0));
  if (!isReadable(header)) throw new BookError('packing');
  const cover = coverNumber(header);
  return {
    title: titleOf(header),
    author: extraText(header, 100),
    cover: cover === null ? null : (pictureOf(records, header, cover)?.bytes ?? null),
  };
}

export function readMobi(bytes: Uint8Array): Converted {
  const records = new Records(bytes);
  const header = headerOf(records.get(0));
  const text = firstFlow(records, header, textBytes(records, header));
  const html = decode(text, header.utf8);

  const pictures = new Map<string, Picture>();
  /** The name of a picture is its number. */
  const pictureAt = (number: number): string | null => {
    const name = String(number);
    if (pictures.has(name)) return name;
    const picture = pictureOf(records, header, number);
    if (!picture) return null;
    pictures.set(name, picture);
    return name;
  };
  const root = parseXml(header.version >= 8 ? joinFrames(html) : html, { html: true });
  const numberOf = (attributes: Readonly<Record<string, string>>): number => {
    const embedded = /^kindle:embed:([\da-v]+)/i.exec(attributes['src'] ?? '')?.[1];
    return embedded ? parseInt(embedded, 32) : Number(attributes['recindex'] ?? 0) || 0;
  };
  // Found now, so they are known before the chapters are asked for.
  toChapters(root, (attributes) => pictureAt(numberOf(attributes)));

  const cover = coverNumber(header);
  return {
    title: titleOf(header),
    author: extraText(header, 100),
    language: extraText(header, 524),
    pictures,
    cover: cover === null ? null : pictureAt(cover),
    chapters: (nameOf) =>
      toChapters(root, (attributes) => {
        const name = pictureAt(numberOf(attributes));
        return name ? nameOf(name) : null;
      }),
  };
}
