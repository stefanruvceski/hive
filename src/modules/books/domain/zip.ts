// Reads a ZIP from storage piece by piece: only the list of files and the ones asked for are ever in
// memory, so a 200 MB comic opens as fast as a small book. Pure; tested in zip.test.ts.
//
// A downloaded book is untrusted: every size is checked before anything is read or unpacked.
import { inflateSync } from 'fflate';

/** Something to read parts of: a file on the phone, or bytes in a test. */
export type ByteSource = {
  size: number;
  read: (offset: number, length: number) => Promise<Uint8Array>;
};

export type ZipEntry = {
  name: string;
  /** 0 stored, 8 deflated. */
  method: number;
  packed: number;
  size: number;
  offset: number;
};

export class BadZipError extends Error {
  constructor(reason: string) {
    super(`Not a ZIP Hive can read: ${reason}`);
    this.name = 'BadZipError';
  }
}

const END = 0x06054b50;
const ENTRY = 0x02014b50;
const LOCAL = 0x04034b50;
const END_SIZE = 22;
const ENTRY_SIZE = 46;
const LOCAL_SIZE = 30;
/** The end record is followed by a comment of at most this. */
const LONGEST_COMMENT = 0xffff;
const MAX_DIRECTORY = 16 * 1024 * 1024;
const MAX_ENTRIES = 50_000;

const viewOf = (bytes: Uint8Array) =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

const text = new TextDecoder();

async function exactly(source: ByteSource, offset: number, length: number): Promise<Uint8Array> {
  if (offset < 0 || length < 0 || offset + length > source.size) throw new BadZipError('cut short');
  const bytes = await source.read(offset, length);
  if (bytes.length !== length) throw new BadZipError('cut short');
  return bytes;
}

/** The files in it, folders left out. */
export async function readZip(source: ByteSource): Promise<ZipEntry[]> {
  const tailSize = Math.min(source.size, END_SIZE + LONGEST_COMMENT);
  const tail = await exactly(source, source.size - tailSize, tailSize);
  const view = viewOf(tail);
  let end = tailSize - END_SIZE;
  while (end >= 0 && view.getUint32(end, true) !== END) end -= 1;
  if (end < 0) throw new BadZipError('no end record');

  const count = view.getUint16(end + 10, true);
  const size = view.getUint32(end + 12, true);
  const offset = view.getUint32(end + 16, true);
  // 0xffff… means the numbers are elsewhere (ZIP64): only for files over 4 GB.
  if (size > MAX_DIRECTORY || count > MAX_ENTRIES || count === 0xffff) {
    throw new BadZipError('too many files');
  }
  const directory = await exactly(source, offset, size);
  return listOf(directory, count);
}

function listOf(directory: Uint8Array, count: number): ZipEntry[] {
  const view = viewOf(directory);
  const entries: ZipEntry[] = [];
  let at = 0;
  for (let index = 0; index < count; index += 1) {
    if (at + ENTRY_SIZE > directory.length || view.getUint32(at, true) !== ENTRY) {
      throw new BadZipError('damaged list');
    }
    const flags = view.getUint16(at + 8, true);
    const nameLength = view.getUint16(at + 28, true);
    const next =
      at + ENTRY_SIZE + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    if (next > directory.length) throw new BadZipError('damaged list');
    const name = text.decode(directory.subarray(at + ENTRY_SIZE, at + ENTRY_SIZE + nameLength));
    // An encrypted file is as good as not there.
    if (!name.endsWith('/') && (flags & 1) === 0) {
      entries.push({
        name,
        method: view.getUint16(at + 10, true),
        packed: view.getUint32(at + 20, true),
        size: view.getUint32(at + 24, true),
        offset: view.getUint32(at + 42, true),
      });
    }
    at = next;
  }
  return entries;
}

/** One file, unpacked. `limit` is the most it may be; what the ZIP says of itself is not trusted. */
export async function readEntry(
  source: ByteSource,
  entry: ZipEntry,
  limit: number,
): Promise<Uint8Array> {
  if (entry.size > limit || entry.packed > limit) throw new BadZipError('a file is too large');
  const head = viewOf(await exactly(source, entry.offset, LOCAL_SIZE));
  if (head.getUint32(0, true) !== LOCAL) throw new BadZipError('damaged file');
  const start = entry.offset + LOCAL_SIZE + head.getUint16(26, true) + head.getUint16(28, true);
  const packed = await exactly(source, start, entry.packed);
  if (entry.method === 0) return packed;
  if (entry.method !== 8) throw new BadZipError('unknown packing');
  try {
    // The room is fixed beforehand, so a file that unpacks to more than it said takes no more memory.
    return inflateSync(packed, { out: new Uint8Array(entry.size) });
  } catch {
    throw new BadZipError('damaged file');
  }
}

/** A path inside the ZIP, from the file that mentions it: `../Images/a.jpg` in `OEBPS/Text/1.xhtml`. */
export function resolveName(from: string, href: string): string {
  const [path = ''] = href.split(/[#?]/);
  let decoded = path;
  try {
    decoded = decodeURIComponent(path);
  } catch {
    // A stray % is part of the name then.
  }
  const parts = decoded.startsWith('/') ? [] : from.split('/').slice(0, -1);
  for (const part of decoded.split('/')) {
    if (part === '..') parts.pop();
    else if (part !== '' && part !== '.') parts.push(part);
  }
  return parts.join('/');
}
