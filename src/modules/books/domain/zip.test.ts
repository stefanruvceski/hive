import { strToU8 } from 'fflate';

import { sourceOf, zipOf } from './testing/bytes';
import { BadZipError, readEntry, readZip, resolveName } from './zip';

const LIMIT = 1024 * 1024;
const long = 'the same words again and again. '.repeat(500);

it('lists the files and unpacks only the one asked for', async () => {
  const padding = Uint8Array.from({ length: 300_000 }, (_, at) => (at * 7919) & 0xff);
  const reads: number[] = [];
  const source = sourceOf(zipOf({ 'a/one.txt': long, 'big.bin': padding, 'č.txt': 'ž' }), reads);

  const entries = await readZip(source);
  expect(entries.map(({ name, size }) => [name, size])).toEqual([
    ['a/one.txt', long.length],
    ['big.bin', padding.length],
    ['č.txt', 2],
  ]);
  const [one] = entries;
  if (!one) throw new Error('no entry');
  await expect(readEntry(source, one, LIMIT)).resolves.toEqual(strToU8(long));
  // The large file next to it was never read.
  expect(Math.max(...reads)).toBeLessThan(70_000);
});

it('refuses a file that says it is larger than allowed, before unpacking it', async () => {
  const source = sourceOf(zipOf({ 'a.txt': long }));
  const [entry] = await readZip(source);
  if (!entry) throw new Error('no entry');

  await expect(readEntry(source, entry, 100)).rejects.toThrow(BadZipError);
  // It lies about its size: what comes out is never more than the room it asked for.
  const small = await readEntry(source, { ...entry, size: 10 }, LIMIT).catch(() => null);
  expect(small?.length ?? 0).toBeLessThanOrEqual(10);
});

it.each([
  ['nothing', new Uint8Array()],
  ['text', strToU8('not a zip at all, but long enough to look at')],
  ['a zip cut short', zipOf({ 'a.txt': long }).subarray(0, 60)],
])('says so for %s', async (_name, bytes) => {
  await expect(readZip(sourceOf(bytes))).rejects.toThrow(BadZipError);
});

it('says so when the list of files is damaged', async () => {
  const bytes = zipOf({ 'a.txt': 'a' });
  const end = bytes.length - 22;
  const view = new DataView(bytes.buffer, bytes.byteOffset);
  view.setUint32(end + 16, 5, true);
  await expect(readZip(sourceOf(bytes))).rejects.toThrow('damaged list');
  view.setUint32(end + 16, 0xfffffff0, true);
  await expect(readZip(sourceOf(bytes))).rejects.toThrow('cut short');
});

it.each([
  ['OPS/book.opf', 'images/a%20b.jpg', 'OPS/images/a b.jpg'],
  ['OPS/text/1.xhtml', '../images/a.jpg#x', 'OPS/images/a.jpg'],
  ['book.opf', '/cover.jpg', 'cover.jpg'],
  ['a/b.opf', '../../../../etc/passwd', 'etc/passwd'],
  ['a/b.opf', '100%.jpg', 'a/100%.jpg'],
])('from %s, %s is %s', (from, href, name) => {
  expect(resolveName(from, href)).toBe(name);
});
